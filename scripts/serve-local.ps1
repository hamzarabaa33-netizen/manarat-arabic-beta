param([int]$Port = 8765, [switch]$NoBrowser, [switch]$NoAI)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $root 'midad-precache.js') -Raw -Encoding UTF8
$match = [regex]::Match($manifest, '(?s)self\.MIDAD_FILES\s*=\s*(\[.*?\]);')
if (!$match.Success) { throw 'تعذر قراءة قائمة ملفات التطبيق.' }
$parsed = $match.Groups[1].Value | ConvertFrom-Json
$files = @($parsed) + @('sw.js')
if ($Port -lt 1024 -or $Port -gt 65535) { throw 'رقم المنفذ غير صالح.' }

Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Diagnostics;
public sealed class MidadOwnedJob : IDisposable {
  [StructLayout(LayoutKind.Sequential)] struct Basic {
    public long ProcessTime,JobTime; public uint Flags; public UIntPtr Min,Max;
    public uint Active; public UIntPtr Affinity; public uint Priority,Scheduling;
  }
  [StructLayout(LayoutKind.Sequential)] struct Io {
    public ulong ReadOps,WriteOps,OtherOps,ReadBytes,WriteBytes,OtherBytes;
  }
  [StructLayout(LayoutKind.Sequential)] struct Extended {
    public Basic Limits; public Io IoInfo; public UIntPtr ProcessMemory,JobMemory,PeakProcess,PeakJob;
  }
  [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a,string b);
  [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr h,int c,ref Extended v,uint n);
  [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr h,IntPtr p);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  IntPtr handle;
  public MidadOwnedJob() {
    handle=CreateJobObject(IntPtr.Zero,null);
    if(handle==IntPtr.Zero)throw new IOException("Job creation failed");
    Extended limits=new Extended();limits.Limits.Flags=0x2000;
    if(!SetInformationJobObject(handle,9,ref limits,(uint)Marshal.SizeOf(typeof(Extended)))) {
      CloseHandle(handle);handle=IntPtr.Zero;throw new IOException("Job configuration failed");
    }
  }
  public void Add(Process p) { if(!AssignProcessToJobObject(handle,p.Handle))throw new IOException("Job assignment failed"); }
  public void Dispose() { if(handle!=IntPtr.Zero){CloseHandle(handle);handle=IntPtr.Zero;} }
}
public sealed class MidadLocalServer {
  readonly TcpListener listener;
  readonly Dictionary<string,string> files = new Dictionary<string,string>(StringComparer.Ordinal);
  readonly int port;
  public MidadLocalServer(string root, string[] manifest, int port) {
    this.port=port;
    string prefix=Path.GetFullPath(root).TrimEnd(Path.DirectorySeparatorChar)+Path.DirectorySeparatorChar;
    foreach(string item in manifest) {
      string name=item=="./" ? "index.html" : item;
      if(name.Length>150)throw new IOException("Invalid manifest entry length: "+name.Length);
      string full=Path.GetFullPath(Path.Combine(prefix,name.Replace('/',Path.DirectorySeparatorChar)));
      if(!full.StartsWith(prefix,StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
        throw new IOException("Missing or invalid application file: "+name);
      files["/"+name.Replace('\\','/')]=full;
    }
    files["/"]=Path.Combine(prefix,"index.html");
    listener=new TcpListener(IPAddress.Loopback,port);
    listener.Start();
  }
  static string Mime(string path) {
    switch(Path.GetExtension(path).ToLowerInvariant()) {
      case ".html": return "text/html; charset=utf-8";
      case ".js": return "text/javascript; charset=utf-8";
      case ".css": return "text/css; charset=utf-8";
      case ".svg": return "image/svg+xml";
      case ".png": return "image/png";
      case ".jpg": return "image/jpeg";
      case ".webmanifest": return "application/manifest+json";
      default: return "application/octet-stream";
    }
  }
  void Reply(NetworkStream stream,int code,string type,byte[] data,bool head) {
    string reason=code==200?"OK":code==405?"Method Not Allowed":"Not Found";
    string header="HTTP/1.1 "+code+" "+reason+"\r\nContent-Type: "+type+
      "\r\nContent-Length: "+data.Length+"\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n";
    header=header.Replace("Connection: close","Content-Security-Policy: connect-src 'self' http://127.0.0.1:8787; object-src 'none'\r\nConnection: close");
    byte[] bytes=Encoding.ASCII.GetBytes(header);
    stream.Write(bytes,0,bytes.Length);
    if(!head)stream.Write(data,0,data.Length);
  }
  void Handle(object state) {
    using(TcpClient client=(TcpClient)state) {
      try {
        client.ReceiveTimeout=5000;client.SendTimeout=15000;
        using(NetworkStream stream=client.GetStream()) {
          StreamReader reader=new StreamReader(stream,Encoding.ASCII,false,1024,true);
          string line=reader.ReadLine();
          if(line==null || line.Length>8192)return;
          string[] parts=line.Split(' ');
          if(parts.Length<2)return;
          bool head=parts[0]=="HEAD";
          if(parts[0]!="GET"&&!head){Reply(stream,405,"text/plain",new byte[0],false);return;}
          string path=Uri.UnescapeDataString(parts[1].Split('?')[0]);
          string file;
          if(!files.TryGetValue(path,out file)){Reply(stream,404,"text/plain",new byte[0],head);return;}
          Reply(stream,200,Mime(file),File.ReadAllBytes(file),head);
        }
      } catch(Exception) { }
    }
  }
  public void Run() {
    try { while(true) { TcpClient client=listener.AcceptTcpClient(); ThreadPool.QueueUserWorkItem(Handle,client); } }
    finally { listener.Stop(); }
  }
  public void Stop() { listener.Stop(); }
}
'@
try {
  $server = [MidadLocalServer]::new($root, [string[]]$files, $Port)
} catch {
  throw "تعذر تشغيل مداد على المنفذ $Port. تحقق من عدم تشغيل نسخة أخرى. $($_.Exception.Message)"
}
$url = "http://127.0.0.1:$Port/"
$ownedProcesses = @()
$job = $null
$engine = Join-Path $root 'engines\llama\llama-server.exe'
$model = Join-Path $root 'engines\models\qwen2.5-0.5b-instruct-q4_k_m.gguf'
if (!$NoAI -and (Test-Path -LiteralPath $engine) -and (Test-Path -LiteralPath $model)) {
  $bundledNode = Join-Path $root 'engines\node\node.exe'
  $node = if (Test-Path -LiteralPath $bundledNode) { $bundledNode } else { (Get-Command node.exe -ErrorAction SilentlyContinue).Source }
  $portsFree = $true
  foreach ($p in @(8787,8788)) {
    $probe = [Net.Sockets.TcpClient]::new()
    try { $probe.Connect('127.0.0.1',$p); $portsFree = $false }
    catch { } finally { $probe.Dispose() }
  }
  if ($node -and $portsFree) {
    try {
      try { $job = [MidadOwnedJob]::new() } catch { Write-Warning 'تعذر إنشاء مجموعة العمليات. سيجري الإيقاف عند الإغلاق المعتاد.' }
      $ownedProcesses += Start-Process -FilePath $engine -ArgumentList @('-m',('"' + $model + '"'),
        '--host','127.0.0.1','--port','8788','--alias','midad-local','-c','1536','-t','2','-np','1','-ngl','0',
        '-b','128','-ub','64','--no-webui','--cors-origins','http://127.0.0.1:8787','--no-cors-credentials','--cache-ram','0') -WindowStyle Hidden -PassThru
      if ($job) { try { $job.Add($ownedProcesses[-1]) } catch { Write-Warning 'تعذر ربط عملية المحرك بمجموعة الإيقاف.' } }
      $gateway = Join-Path $root 'scripts\local-ai-gateway-10.mjs'
      $ownedProcesses += Start-Process -FilePath $node -ArgumentList ('"' + $gateway + '"') -WindowStyle Hidden -PassThru
      if ($job) { try { $job.Add($ownedProcesses[-1]) } catch { Write-Warning 'تعذر ربط البوابة بمجموعة الإيقاف.' } }
      Write-Host 'بدأ محرك الذكاء المحلي الاختياري.'
    } catch {
      Write-Warning 'تعذر بدء محرك الذكاء المحلي. تبقى الأدوات اليدوية متاحة.'
    }
  } else { Write-Warning 'يتطلب الذكاء المحلي Node.js ومنافذ 8787 و8788 متاحة.' }
}
Write-Host "مداد — الاستوديو البيداغوجي للأستاذ"
Write-Host "العنوان المحلي $url"
Write-Host 'اترك هذه النافذة مفتوحة أثناء الاستخدام. للإيقاف اضغط Ctrl+C.'
try {
  if (!$NoBrowser) { Start-Process $url }
  $server.Run()
} finally {
  $server.Stop()
  foreach ($process in $ownedProcesses) {
    if (!$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
  }
  if ($job) { $job.Dispose() }
}

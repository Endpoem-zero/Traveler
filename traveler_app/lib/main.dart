import 'dart:async';
import 'dart:collection';
import 'dart:convert' show base64Decode, jsonEncode;
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart'
    show rootBundle, SystemChrome, SystemUiOverlayStyle, SystemNavigator, MethodChannel, PlatformException;
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:permission_handler/permission_handler.dart';

/// 本地资源服务器的固定端口。
/// 固定端口是为了让 WebView 的 origin（http://127.0.0.1:18765）保持稳定，
/// 这样 IndexedDB 里的记录、素材、剪映工程、已点亮城市才能跨启动保留。
const int kLocalPort = 18765;
const Color kBg = Color(0xFF0A0D14);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: kBg,
    systemNavigationBarIconBrightness: Brightness.light,
  ));
  runApp(const TravelerApp());
}


/// 注入到网页最前面的脚本：
/// 拦截 <a download href="blob:..."> 的点击（「保存视频」「导出完整备份」走的都是这条路），
/// 用 fetch 把 blob 读成字节，分块 base64 交给 Flutter 端落盘。
/// Android WebView 默认处理不了 blob: 的下载，所以必须接管。
const String kBlobDownloadShim = r"""
(function () {
  if (window.__travelerBridgeInstalled) return;
  window.__travelerBridgeInstalled = true;
  var busy = false;
  function toBase64(u8) {
    var s = '';
    var step = 0x8000;
    for (var i = 0; i < u8.length; i += step) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + step));
    }
    return btoa(s);
  }
  async function saveUrl(url, name, type) {
    if (busy) return;
    busy = true;
    try {
      var res = await fetch(url);
      var blob = await res.blob();
      var buf = new Uint8Array(await blob.arrayBuffer());
      await window.flutter_inappwebview.callHandler('travelerBegin', name, type || blob.type || '', buf.length);
      var step = 3 * 1024 * 256;
      for (var i = 0; i < buf.length; i += step) {
        await window.flutter_inappwebview.callHandler('travelerChunk', toBase64(buf.subarray(i, i + step)));
      }
      await window.flutter_inappwebview.callHandler('travelerEnd');
    } catch (e) {
      try { await window.flutter_inappwebview.callHandler('travelerFail', String(e)); } catch (_) {}
    } finally {
      busy = false;
    }
  }
  window.__travelerSaveUrl = saveUrl;
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    var a = (t && t.closest) ? t.closest('a[download]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (href.indexOf('blob:') !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    var name = a.getAttribute('download') || 'traveler-export.bin';
    saveUrl(href, name, '');
  }, true);
})();
""";

String mimeFromName(String name) {
  final l = name.toLowerCase();
  if (l.endsWith('.webm')) return 'video/webm';
  if (l.endsWith('.mp4')) return 'video/mp4';
  if (l.endsWith('.zip')) return 'application/zip';
  if (l.endsWith('.json')) return 'application/json';
  if (l.endsWith('.png')) return 'image/png';
  if (l.endsWith('.jpg') || l.endsWith('.jpeg')) return 'image/jpeg';
  if (l.endsWith('.txt')) return 'text/plain';
  return 'application/octet-stream';
}

class TravelerApp extends StatelessWidget {
  const TravelerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Traveler · 把生活留在风景里',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        scaffoldBackgroundColor: kBg,
        colorScheme: const ColorScheme.dark(surface: kBg),
      ),
      home: const WebShellPage(),
    );
  }
}

// ───────────────────────── 本地静态服务器（从 Flutter assets 读 dist） ─────────────────────────
class AssetServer {
  AssetServer({this.port = kLocalPort});
  final int port;
  HttpServer? _server;

  Future<void> start() async {
    try {
      _server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);
    } on SocketException {
      // 上一次进程可能还没完全释放端口，稍等重试一次
      await Future<void>.delayed(const Duration(milliseconds: 400));
      _server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);
    }
    _server!.listen(_handle);
  }

  Future<void> stop() async {
    try {
      await _server?.close(force: true);
    } catch (_) {}
    _server = null;
  }

  static String _mime(String path) {
    final p = path.toLowerCase();
    if (p.endsWith('.html') || p.endsWith('.htm')) return 'text/html; charset=utf-8';
    if (p.endsWith('.js') || p.endsWith('.mjs')) return 'text/javascript; charset=utf-8';
    if (p.endsWith('.css')) return 'text/css; charset=utf-8';
    if (p.endsWith('.json')) return 'application/json; charset=utf-8';
    if (p.endsWith('.webmanifest')) return 'application/manifest+json; charset=utf-8';
    if (p.endsWith('.png')) return 'image/png';
    if (p.endsWith('.jpg') || p.endsWith('.jpeg')) return 'image/jpeg';
    if (p.endsWith('.webp')) return 'image/webp';
    if (p.endsWith('.gif')) return 'image/gif';
    if (p.endsWith('.svg')) return 'image/svg+xml';
    if (p.endsWith('.ico')) return 'image/x-icon';
    if (p.endsWith('.wasm')) return 'application/wasm';
    if (p.endsWith('.woff2')) return 'font/woff2';
    if (p.endsWith('.woff')) return 'font/woff';
    if (p.endsWith('.ttf')) return 'font/ttf';
    if (p.endsWith('.mp4')) return 'video/mp4';
    if (p.endsWith('.webm')) return 'video/webm';
    if (p.endsWith('.mp3')) return 'audio/mpeg';
    return 'application/octet-stream';
  }

  static String _cacheControl(String path) {
    // sw.js、入口 html、manifest 每次都向本地服务确认，其余静态资源可缓存
    final p = path.toLowerCase();
    if (p == '/sw.js' || p == '/index.html' || p == '/manifest.webmanifest' || p == '/') {
      return 'no-cache';
    }
    return 'public, max-age=3600';
  }

  Future<void> _handle(HttpRequest req) async {
    final res = req.response;
    try {
      if (req.method != 'GET' && req.method != 'HEAD') {
        res.statusCode = HttpStatus.methodNotAllowed;
        await res.close();
        return;
      }
      var path = Uri.decodeComponent(req.uri.path);
      if (path.isEmpty) path = '/';
      final segs = path
          .split('/')
          .where((s) => s.isNotEmpty && s != '.' && s != '..')
          .toList();
      var clean = '/${segs.join('/')}';
      if (clean == '/') clean = '/index.html';

      ByteData? data;
      try {
        data = await rootBundle.load('assets/web$clean');
      } catch (_) {
        data = null;
      }
      // SPA 兜底：无扩展名的路径回退到 index.html
      if (data == null && !segs.isEmpty && !segs.last.contains('.')) {
        try {
          data = await rootBundle.load('assets/web/index.html');
          clean = '/index.html';
        } catch (_) {
          data = null;
        }
      }
      if (data == null) {
        res.statusCode = HttpStatus.notFound;
        res.headers.contentType = ContentType('text', 'plain', charset: 'utf-8');
        res.write('404 Not Found');
        await res.close();
        return;
      }
      final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
      res.statusCode = HttpStatus.ok;
      res.headers.set(HttpHeaders.contentTypeHeader, _mime(clean));
      res.headers.set(HttpHeaders.cacheControlHeader, _cacheControl(clean));
      res.headers.contentLength = bytes.length;
      if (req.method != 'HEAD') res.add(bytes);
      await res.close();
    } catch (_) {
      try {
        res.statusCode = HttpStatus.internalServerError;
        await res.close();
      } catch (_) {}
    }
  }
}

// ───────────────────────── 外壳界面 ─────────────────────────
class WebShellPage extends StatefulWidget {
  const WebShellPage({super.key});

  @override
  State<WebShellPage> createState() => _WebShellPageState();
}

class _WebShellPageState extends State<WebShellPage> {
  final AssetServer _server = AssetServer();
  InAppWebViewController? _web;
  bool _ready = false;
  String? _error;
  double _progress = 0;

  static const MethodChannel _saveChannel = MethodChannel('traveler/save');
  BytesBuilder? _dlBytes;
  String? _dlName;
  String? _dlMime;

  void _toast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(msg),
      backgroundColor: const Color(0xFF141826),
      behavior: SnackBarBehavior.floating,
      duration: const Duration(seconds: 3),
    ));
  }

  void _registerBridge(InAppWebViewController controller) {
    controller.addJavaScriptHandler(handlerName: 'travelerBegin', callback: (args) async {
      _dlBytes = BytesBuilder(copy: false);
      _dlName = args.isNotEmpty ? '${args[0]}' : 'traveler-export.bin';
      _dlMime = args.length > 1 ? '${args[1]}' : '';
      return null;
    });
    controller.addJavaScriptHandler(handlerName: 'travelerChunk', callback: (args) async {
      if (args.isEmpty || _dlBytes == null) return null;
      try {
        _dlBytes!.add(base64Decode('${args[0]}'));
      } catch (_) {}
      return null;
    });
    controller.addJavaScriptHandler(handlerName: 'travelerEnd', callback: (args) async {
      final bytes = _dlBytes?.takeBytes() ?? Uint8List(0);
      _dlBytes = null;
      final name = _dlName ?? 'traveler-export.bin';
      var mime = _dlMime ?? '';
      if (mime.isEmpty) mime = mimeFromName(name);
      if (bytes.isEmpty) {
        _toast('导出文件为空');
        return null;
      }
      try {
        // Android 9 及以下写公共下载目录需要存储权限；10+ 走 MediaStore 不需要
        try {
          await Permission.storage.request();
        } catch (_) {}
        final saved = await _saveChannel.invokeMethod<String>('saveToDownloads', {
          'name': name,
          'mime': mime,
          'bytes': bytes,
        });
        _toast('已保存到 ${saved ?? '下载/Traveler'}');
        return saved;
      } on PlatformException catch (e) {
        _toast('保存失败：${e.message ?? e.code}');
        return null;
      } catch (e) {
        _toast('保存失败：$e');
        return null;
      }
    });
    controller.addJavaScriptHandler(handlerName: 'travelerFail', callback: (args) async {
      _toast('导出文件读取失败：${args.isNotEmpty ? args[0] : ''}');
      return null;
    });
  }

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    try {
      await _server.start();
      if (mounted) setState(() => _ready = true);
    } catch (e) {
      if (mounted) setState(() => _error = '本地页面服务启动失败：$e');
    }
  }

  @override
  void dispose() {
    _server.stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        final web = _web;
        if (web != null) {
          try {
            if (await web.canGoBack()) {
              await web.goBack();
              return;
            }
          } catch (_) {}
        }
        await SystemNavigator.pop();
      },
      child: Scaffold(
        backgroundColor: kBg,
        body: SafeArea(
          child: _error != null
              ? _ErrorView(message: _error!)
              : !_ready
                  ? const _SplashView()
                  : Stack(
                      children: [
                        InAppWebView(
                          initialUrlRequest: URLRequest(
                            url: WebUri('http://127.0.0.1:$kLocalPort/'),
                          ),
                          initialSettings: InAppWebViewSettings(
                            javaScriptEnabled: true,
                            domStorageEnabled: true,
                            databaseEnabled: true,
                            geolocationEnabled: true,
                            mediaPlaybackRequiresUserGesture: false,
                            allowFileAccess: true,
                            allowContentAccess: true,
                            supportZoom: false,
                            useShouldInterceptRequest: false,
                            cacheEnabled: true,
                            transparentBackground: false,
                            verticalScrollBarEnabled: false,
                            overScrollMode: OverScrollMode.NEVER,
                            useOnDownloadStart: true,
                          ),
                          initialUserScripts: UnmodifiableListView<UserScript>([
                            UserScript(
                              source: kBlobDownloadShim,
                              injectionTime: UserScriptInjectionTime.AT_DOCUMENT_START,
                              forMainFrameOnly: true,
                            ),
                          ]),
                          onWebViewCreated: (controller) {
                            _web = controller;
                            _registerBridge(controller);
                          },
                          onDownloadStartRequest: (controller, request) {
                            final url = request.url.toString();
                            final name = request.suggestedFilename ?? 'traveler-export.bin';
                            // 正常情况已经被 kBlobDownloadShim 的 click 拦截；这里兜底一次
                            if (url.startsWith('blob:')) {
                              controller.evaluateJavascript(
                                source: 'window.__travelerSaveUrl && window.__travelerSaveUrl(${jsonEncode(url)}, ${jsonEncode(name)}, ${jsonEncode(request.mimeType ?? '')})',
                              );
                            }
                          },
                          onProgressChanged: (controller, progress) {
                            if (mounted) setState(() => _progress = progress / 100.0);
                          },
                          onLoadStop: (controller, url) {
                            if (mounted) setState(() => _progress = 1.0);
                          },
                          onConsoleMessage: (controller, consoleMessage) {
                            debugPrint('[web] ${consoleMessage.message}');
                          },
                          onReceivedError: (controller, request, error) {
                            debugPrint('[web][error] ${request.url} ${error.description}');
                          },
                          // 页面调用 navigator.geolocation 时触发：先要 Android 运行时定位权限，再授权给页面
                          onGeolocationPermissionsShowPrompt: (controller, origin) async {
                            final status = await Permission.location.request();
                            return GeolocationPermissionShowPromptResponse(
                              origin: origin,
                              allow: status.isGranted,
                              retain: false,
                            );
                          },
                          onPermissionRequest: (controller, request) async {
                            return PermissionResponse(
                              resources: request.resources,
                              action: PermissionResponseAction.GRANT,
                            );
                          },
                        ),
                        if (_progress < 1.0)
                          Positioned(
                            top: 0,
                            left: 0,
                            right: 0,
                            child: LinearProgressIndicator(
                              value: _progress > 0 ? _progress : null,
                              minHeight: 2,
                              backgroundColor: Colors.transparent,
                              color: const Color(0xFF5B7CFA),
                            ),
                          ),
                      ],
                    ),
        ),
      ),
    );
  }
}

class _SplashView extends StatelessWidget {
  const _SplashView();

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          SizedBox(
            width: 28,
            height: 28,
            child: CircularProgressIndicator(strokeWidth: 2.5, color: Color(0xFF5B7CFA)),
          ),
          SizedBox(height: 14),
          Text('Traveler', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: Colors.white)),
          SizedBox(height: 4),
          Text('把生活留在风景里', style: TextStyle(fontSize: 12, color: Colors.white54)),
        ],
      ),
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.error_outline, size: 44, color: Colors.white54),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, color: Colors.white70, height: 1.6)),
          ],
        ),
      ),
    );
  }
}

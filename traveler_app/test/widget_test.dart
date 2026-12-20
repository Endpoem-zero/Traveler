import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:traveler_app/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  // flutter_test 默认把所有 HTTP mock 成 400；这里要连真实的本机回环服务
  HttpOverrides.global = null;

  test('本地资源服务端口固定，保证 WebView origin 稳定', () {
    expect(kLocalPort, 18765);
    expect(AssetServer().port, kLocalPort);
  });

  test('AssetServer 从内置 assets 返回 index.html 与 js，MIME 正确', () async {
    final server = AssetServer(port: 19876);
    await server.start();
    final client = HttpClient();
    try {
      final req = await client.getUrl(Uri.parse('http://127.0.0.1:19876/'));
      final res = await req.close();
      final body = await res.transform(const SystemEncoding().decoder).join();
      expect(res.statusCode, 200);
      expect(res.headers.contentType?.mimeType, 'text/html');
      expect(body.contains('Traveler'), isTrue);
      expect(res.headers.value('cache-control'), 'no-cache');

      final req2 = await client
          .getUrl(Uri.parse('http://127.0.0.1:19876/assets/index-TxLO1feI.js'));
      final res2 = await req2.close();
      final bytes = await res2.fold<List<int>>(<int>[], (a, b) => a..addAll(b));
      expect(res2.statusCode, 200);
      expect(res2.headers.contentType?.mimeType, 'text/javascript');
      expect(bytes.length, 387233);

      final req3 = await client.getUrl(Uri.parse('http://127.0.0.1:19876/not-exist.js'));
      final res3 = await req3.close();
      await res3.drain<void>();
      expect(res3.statusCode, 404);

      // 路径穿越不应读出资源
      final req4 = await client.getUrl(Uri.parse('http://127.0.0.1:19876/../../pubspec.yaml'));
      final res4 = await req4.close();
      await res4.drain<void>();
      expect(res4.statusCode, 404);
    } finally {
      client.close(force: true);
      await server.stop();
    }
  });
}

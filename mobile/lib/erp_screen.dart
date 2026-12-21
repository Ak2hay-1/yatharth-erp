import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'brand.dart';
import 'native_channel.dart';

/// The whole ERP, in a web view tuned for phones, with native printing,
/// file saving/sharing, photo and file uploads, back button and offline screen.
class ErpScreen extends StatefulWidget {
  const ErpScreen({super.key, this.controllerOverride});

  /// For tests: skip creating a platform web view.
  final WebViewController? controllerOverride;

  @override
  State<ErpScreen> createState() => _ErpScreenState();
}

class _ErpScreenState extends State<ErpScreen> {
  late final WebViewController _controller;
  String _bridgeScript = '';
  int _progress = 0;
  bool _firstLoadDone = false;
  bool _offline = false;
  Uri? _failedUrl;

  @override
  void initState() {
    super.initState();
    _controller = widget.controllerOverride ?? _createController();
  }

  WebViewController _createController() {
    final controller = WebViewController();
    rootBundle.loadString('assets/yatharth-bridge.js').then((s) => _bridgeScript = s);

    controller
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Brand.background)
      ..addJavaScriptChannel('YatharthNative', onMessageReceived: _onBridgeMessage)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) {
          if (mounted) setState(() => _progress = p);
        },
        onPageStarted: (_) {
          if (mounted && _offline) setState(() => _offline = false);
        },
        onPageFinished: (url) async {
          if (_isErp(Uri.tryParse(url)) && _bridgeScript.isNotEmpty) {
            await controller.runJavaScript(_bridgeScript);
          }
          if (mounted) setState(() => _firstLoadDone = true);
        },
        onWebResourceError: (error) {
          if (error.isForMainFrame != true) return;
          if (!mounted) return;
          setState(() {
            _offline = true;
            _firstLoadDone = true;
            _failedUrl = Uri.tryParse(error.url ?? '');
          });
        },
        onNavigationRequest: (request) {
          final uri = Uri.tryParse(request.url);
          if (uri == null) return NavigationDecision.prevent;
          if (!request.isMainFrame) return NavigationDecision.navigate;
          if (_isErp(uri) || uri.scheme == 'about' || uri.scheme == 'blob' || uri.scheme == 'data') {
            return NavigationDecision.navigate;
          }
          // Links to other sites, phone numbers, mail and WhatsApp open outside the app.
          NativeChannel.openExternal(request.url);
          return NavigationDecision.prevent;
        },
      ));

    final platform = controller.platform;
    if (platform is AndroidWebViewController) {
      AndroidWebViewController.enableDebugging(false);
      platform
        ..setMediaPlaybackRequiresUserGesture(true)
        ..setTextZoom(100)
        ..setOnShowFileSelector(_pickFiles);
    }

    controller.loadRequest(Brand.erpHome);
    return controller;
  }

  bool _isErp(Uri? uri) => uri != null && uri.scheme == 'https' && uri.host == Brand.erpHost;

  Future<List<String>> _pickFiles(FileSelectorParams params) {
    final types = params.acceptTypes.where((t) => t.trim().isNotEmpty).toList();
    return NativeChannel.pickFiles(
      acceptTypes: types,
      multiple: params.mode == FileSelectorMode.openMultiple,
      capture: params.isCaptureEnabled,
    );
  }

  Future<void> _onBridgeMessage(JavaScriptMessage message) async {
    // Only the ERP's own pages may use the bridge.
    final current = await _controller.currentUrl();
    if (!_isErp(Uri.tryParse(current ?? ''))) return;

    Map<String, dynamic> msg;
    try {
      msg = jsonDecode(message.message) as Map<String, dynamic>;
    } catch (_) {
      return;
    }

    switch (msg['type']) {
      case 'print':
        final platform = _controller.platform;
        if (platform is AndroidWebViewController) {
          await NativeChannel.print(
            webViewId: platform.webViewIdentifier,
            title: (msg['title'] as String?) ?? 'Yatharth ERP',
          );
        }
      case 'saveFile':
        final data = msg['data'] as String? ?? '';
        if (data.isEmpty) return;
        await NativeChannel.saveFile(
          name: (msg['name'] as String?) ?? 'file',
          mime: (msg['mime'] as String?) ?? 'application/octet-stream',
          bytes: base64Decode(data),
        );
      case 'openExternal':
        final url = msg['url'] as String?;
        if (url != null) await NativeChannel.openExternal(url);
    }
  }

  Future<void> _retry() async {
    setState(() => _offline = false);
    final target = _isErp(_failedUrl) ? _failedUrl! : Brand.erpHome;
    await _controller.loadRequest(target);
  }

  Future<void> _onBack() async {
    if (_offline) {
      await _retry();
      return;
    }
    if (await _controller.canGoBack()) {
      await _controller.goBack();
    } else {
      await SystemNavigator.pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onBack();
      },
      child: Scaffold(
        body: SafeArea(
          child: Stack(
            children: [
              WebViewWidget(controller: _controller),
              if (_progress < 100 && _firstLoadDone && !_offline)
                LinearProgressIndicator(
                  value: _progress / 100,
                  minHeight: 3,
                  backgroundColor: Colors.transparent,
                ),
              if (!_firstLoadDone) const _LaunchView(),
              if (_offline) _OfflineView(onRetry: _retry),
            ],
          ),
        ),
      ),
    );
  }
}

class _LaunchView extends StatelessWidget {
  const _LaunchView();

  @override
  Widget build(BuildContext context) {
    return const ColoredBox(
      color: Brand.background,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Image(image: AssetImage('assets/logo.png'), width: 220),
            SizedBox(height: 28),
            SizedBox(width: 28, height: 28, child: CircularProgressIndicator(strokeWidth: 3)),
            SizedBox(height: 16),
            Text('Opening your ERP…', style: TextStyle(color: Brand.graphiteSoft, fontSize: 15)),
          ],
        ),
      ),
    );
  }
}

class _OfflineView extends StatelessWidget {
  const _OfflineView({required this.onRetry});

  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: Brand.background,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Image(image: AssetImage('assets/logo.png'), width: 200),
              const SizedBox(height: 24),
              Container(
                constraints: const BoxConstraints(maxWidth: 360),
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: Brand.card,
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: const [BoxShadow(color: Color(0x0F23262C), blurRadius: 30, offset: Offset(0, 8))],
                ),
                child: Column(
                  children: [
                    const Text(
                      'No connection to the ERP',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: Brand.graphite),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Check your mobile data or Wi-Fi, then try again. Nothing you saved is lost.',
                      textAlign: TextAlign.center,
                      style: TextStyle(color: Brand.graphiteSoft, height: 1.45),
                    ),
                    const SizedBox(height: 20),
                    FilledButton(onPressed: onRetry, child: const Text('Try again')),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../widgets/common.dart';

/// One chip above a list: sends status and/or filter to /r/{resource}.
class ListFilter {
  const ListFilter(this.label, {this.status = '', this.filter = ''});
  final String label;
  final String status;
  final String filter;
}

/// A searchable, paged list of one ERP resource.
class ResourceList extends StatefulWidget {
  const ResourceList({
    super.key,
    required this.title,
    required this.resource,
    required this.tile,
    this.searchHint = 'Search',
    this.filters = const [],
    this.baseFilter = '',
    this.openDetail,
    this.newLabel,
    this.openNew,
    this.empty = 'Nothing here yet',
    this.searchable = true,
    this.embedded = false,
    this.initialFilter = 0,
  });

  final String title;
  final String resource;
  final String searchHint;
  final List<ListFilter> filters;
  final String baseFilter;
  final Widget Function(BuildContext context, Json row) tile;
  final Widget Function(Json row)? openDetail;
  final String? newLabel;

  /// Opens the "new" form; return the new record id (or anything) to refresh.
  final Future<Object?> Function(BuildContext context)? openNew;
  final String empty;
  final bool searchable;

  /// Inside another screen (e.g. an Inventory tab): no app bar or floating button.
  final bool embedded;
  final int initialFilter;

  @override
  State<ResourceList> createState() => _ResourceListState();
}

class _ResourceListState extends State<ResourceList> {
  final _rows = <Json>[];
  String _q = '';
  late int _filter = widget.initialFilter;
  int _page = 0;
  bool _hasMore = false;
  bool _loading = true;
  String? _error;
  Timer? _debounce;
  int _request = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load(reset: true));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    super.dispose();
  }

  Future<void> _load({bool reset = false}) async {
    final request = ++_request;
    setState(() {
      _loading = true;
      _error = null;
      if (reset) {
        _rows.clear();
        _page = 0;
      }
    });
    final f = widget.filters.isEmpty ? const ListFilter('') : widget.filters[_filter];
    try {
      final data = await SessionScope.api(context).get('/r/${widget.resource}', query: {
        'q': _q,
        'status': f.status,
        'filter': f.filter.isNotEmpty ? f.filter : widget.baseFilter,
        'page': '$_page',
      });
      if (!mounted || request != _request) return;
      setState(() {
        _rows.addAll(data.list('rows'));
        _hasMore = data.boolv('hasMore');
        _page++;
      });
    } on ApiException catch (e) {
      if (mounted && request == _request) setState(() => _error = e.message);
    } finally {
      if (mounted && request == _request) setState(() => _loading = false);
    }
  }

  Future<void> _open(Json row) async {
    final builder = widget.openDetail;
    if (builder == null) return;
    await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => builder(row)));
    if (mounted) _load(reset: true);
  }

  @override
  Widget build(BuildContext context) {
    final content = _content();
    if (widget.embedded) return content;
    return Scaffold(
      appBar: AppBar(title: Text(widget.title)),
      floatingActionButton: widget.openNew == null
          ? null
          : FloatingActionButton.extended(
              onPressed: () async {
                final res = await widget.openNew!(context);
                if (res != null && mounted) _load(reset: true);
              },
              backgroundColor: Brand.orange,
              foregroundColor: Colors.white,
              icon: const Icon(Icons.add),
              label: Text(widget.newLabel ?? 'New'),
            ),
      body: content,
    );
  }

  Widget _content() {
    return Column(children: [
        if (widget.searchable)
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
            child: SearchField(
              hint: widget.searchHint,
              onChanged: (v) {
                _debounce?.cancel();
                _debounce = Timer(const Duration(milliseconds: 350), () {
                  _q = v.trim();
                  _load(reset: true);
                });
              },
            ),
          ),
        if (widget.filters.length > 1)
          SizedBox(
            height: 44,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 12),
              children: [
                for (var i = 0; i < widget.filters.length; i++)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 4),
                    child: ChoiceChip(
                      label: Text(widget.filters[i].label),
                      selected: _filter == i,
                      onSelected: (_) {
                        _filter = i;
                        _load(reset: true);
                      },
                    ),
                  ),
              ],
            ),
          ),
        Expanded(child: _body()),
      ]);
  }

  Widget _body() {
    if (_rows.isEmpty && _loading) return const Center(child: CircularProgressIndicator());
    if (_rows.isEmpty && _error != null) return ErrorView(message: _error!, onRetry: () => _load(reset: true));
    return RefreshIndicator(
      onRefresh: () => _load(reset: true),
      child: _rows.isEmpty
          ? ListView(children: [EmptyView(widget.empty)])
          : ListView.separated(
              padding: EdgeInsets.fromLTRB(16, 8, 16, widget.openNew == null || widget.embedded ? 24 : 96),
              itemCount: _rows.length + 1,
              separatorBuilder: (_, _) => const SizedBox(height: 8),
              itemBuilder: (context, i) {
                if (i == _rows.length) {
                  if (_error != null) return TextButton(onPressed: _load, child: Text('$_error  Try again'));
                  if (!_hasMore) return const SizedBox.shrink();
                  return Center(
                    child: _loading
                        ? const Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator())
                        : TextButton(onPressed: _load, child: const Text('Load more')),
                  );
                }
                final row = _rows[i];
                return Card(
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(onTap: widget.openDetail == null ? null : () => _open(row), child: widget.tile(context, row)),
                );
              },
            ),
    );
  }
}

/// A standard list row: title, subtitle, and an amount or figure with a status pill.
class RowTile extends StatelessWidget {
  const RowTile({super.key, required this.title, this.subtitle, this.trailing, this.status, this.leading});
  final String title;
  final String? subtitle;
  final String? trailing;
  final String? status;
  final Widget? leading;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: leading,
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
      subtitle: subtitle == null || subtitle!.isEmpty ? null : Text(subtitle!),
      trailing: (trailing == null && status == null)
          ? null
          : Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                if (trailing != null) Text(trailing!, style: const TextStyle(fontWeight: FontWeight.w700)),
                if (status != null) ...[const SizedBox(height: 4), StatusPill(status!)],
              ],
            ),
    );
  }
}

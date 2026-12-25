import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../brand.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/files.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../native_channel.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';

Widget _withMeta(BuildContext context, String title, Widget Function(Json meta) builder) => FutureBuilder<Json>(
      future: Meta.load(context),
      builder: (context, snap) => snap.hasData
          ? builder(snap.data!)
          : Scaffold(
              appBar: AppBar(title: Text(title)),
              body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
            ),
    );

class ComplaintsList extends StatelessWidget {
  const ComplaintsList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Complaints',
      resource: 'complaints',
      filters: const [ListFilter('Open', filter: 'open'), ListFilter('Closed', status: 'CLOSED'), ListFilter('All')],
      searchHint: 'Number, customer or description',
      empty: 'No complaints match',
      newLabel: 'New complaint',
      openNew: !canEdit(context, 'quality') ? null : (context) async {
        final res = await openForm(context, const ComplaintForm());
        if (res is Json && context.mounted) await push(context, ComplaintDetail(id: res.str('id')));
        return res;
      },
      openDetail: (r) => ComplaintDetail(id: r.str('id')),
      tile: (context, c) => ListTile(
        title: Text(c.obj('customer').str('name'), style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text([c.str('number'), f.titleCase(c.str('issue')), if (c.obj('item').str('name').isNotEmpty) c.obj('item').str('name'), f.date(c.strOrNull('createdAt'))].join(' · ')),
        trailing: Text(f.titleCase(c.str('status')),
            style: TextStyle(fontWeight: FontWeight.w600, color: c.str('status') == 'CLOSED' ? Brand.ok : Brand.orange)),
      ),
    );
  }
}

class ComplaintForm extends StatelessWidget {
  const ComplaintForm({super.key});

  @override
  Widget build(BuildContext context) {
    return _withMeta(
      context,
      'New complaint',
      (meta) => ErpForm(
        title: 'New complaint',
        intro: 'You can add photos from the complaint page once it is saved.',
        fields: [
          const PickSpec('customerId', 'Customer', resource: 'parties', filter: 'CUSTOMER', required: true),
          SelectSpec('issue', 'Issue', options: Meta.options(meta, 'complaintIssues')),
          const TextSpec('description', 'What happened', kind: TextKind.multiline, required: true),
          const PickSpec('itemId', 'Product', resource: 'items', filter: 'FINISHED'),
          PickSpec('batchId', 'Lot',
              resource: 'batches',
              filter: 'all',
              titleOf: (r) => 'Lot ${r.str('lotNo')}',
              subtitleOf: (r) => '${r.obj('item').str('name')} · exp ${f.date(r.strOrNull('expiryDate'))}'),
          PickSpec('invoiceId', 'Invoice',
              resource: 'invoices',
              titleOf: (r) => r.str('number'),
              subtitleOf: (r) => '${r.obj('customer').str('name')} · ${f.date(r.strOrNull('date'))}'),
        ],
        onSubmit: (v) => SessionScope.api(context).post('/actions/createComplaint', {'fields': v}),
      ),
    );
  }
}

class ComplaintDetail extends StatelessWidget {
  const ComplaintDetail({super.key, required this.id});
  final String id;

  Map<String, String> _current(Json c) => {
        'status': c.str('status'),
        'rootCause': c.str('rootCause'),
        'correction': c.str('correction'),
        'resampleNotes': c.str('resampleNotes'),
        'sopNote': c.str('sopNote'),
      };

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Complaint',
      resource: 'complaints',
      id: id,
      builder: (context, c, reload) {
        Future<void> addPhotos(bool camera) async {
          final files = await NativeChannel.pickFiles(multiple: !camera, camera: camera, imagesOnly: !camera);
          if (files.isEmpty || !context.mounted) return;
          showMessage(context, 'Uploading…');
          final res = await runActionWithFiles(context, 'updateComplaint',
              id: id, fields: _current(c), fileField: 'attachments', files: files);
          if (res != null && context.mounted) {
            showMessage(context, 'Photos added');
            reload();
          }
        }

        return [
          HeaderCard(title: c.str('number'), lines: [
            '${f.titleCase(c.str('issue'))} · ${f.titleCase(c.str('status'))}',
            'Reported ${f.date(c.strOrNull('createdAt'))}',
          ], children: [
            const Divider(height: 24),
            Text(c.obj('customer').str('name'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            contactButtons(c.obj('customer').str('phone')),
          ]),
          InfoCard(title: 'Details', rows: [
            ('What happened', c.str('description')),
            ('Product', c.obj('item').str('name')),
            ('Lot', c.obj('batch').str('lotNo')),
            ('Invoice', c.obj('invoice').str('number')),
          ]),
          InfoCard(title: 'Feedback loop', rows: [
            ('Root cause', c.str('rootCause')),
            ('Correction', c.str('correction')),
            ('Re-sample', c.str('resampleNotes')),
            ('SOP change', c.str('sopNote')),
            ('Closed', c.strOrNull('closedAt') == null ? '' : f.date(c.strOrNull('closedAt'))),
          ]),
          ListCard(title: 'Photos and files', empty: 'None yet', children: [
            for (final a in c.list('attachments'))
              ListTile(
                leading: Icon(a.str('mimeType').startsWith('image/') ? Icons.image_outlined : Icons.attach_file),
                title: Text(a.str('fileName')),
                subtitle: Text(f.date(a.strOrNull('createdAt'))),
                onTap: () => downloadAndShare(context, 'complaint-attachment', a.str('id')),
                trailing: !canDelete(context) ? null : IconButton(
                  tooltip: 'Delete',
                  icon: const Icon(Icons.delete_outline),
                  onPressed: () async {
                    final res = await runErpAction(context, 'deleteComplaintAttachment',
                        id: a.str('id'), confirmTitle: 'Delete ${a.str('fileName')}?', danger: true, confirmLabel: 'Delete');
                    if (res != null) reload();
                  },
                ),
              ),
          ]),
          ActionButtons([
            if (canEdit(context, 'quality')) ...[
              primaryButton('Update', Icons.edit_outlined, () async {
                final res = await openForm(context, _ComplaintUpdateForm(complaint: c));
                if (res != null) reload();
              }),
              secondaryButton('Take photo', Icons.photo_camera_outlined, () => addPhotos(true)),
              secondaryButton('Add files', Icons.attach_file, () => addPhotos(false)),
            ],
            secondaryButton('RCA pack', Icons.download_outlined, () => downloadAndShare(context, 'rca-pack', id)),
          ]),
        ];
      },
    );
  }
}

class _ComplaintUpdateForm extends StatelessWidget {
  const _ComplaintUpdateForm({required this.complaint});
  final Json complaint;

  @override
  Widget build(BuildContext context) {
    final c = complaint;
    return _withMeta(
      context,
      'Update complaint',
      (meta) => ErpForm(
        title: 'Update ${c.str('number')}',
        fields: [
          SelectSpec('status', 'Stage', options: Meta.options(meta, 'complaintStatuses'), initial: c.str('status')),
          TextSpec('rootCause', 'Root cause', kind: TextKind.multiline, initial: c.str('rootCause')),
          TextSpec('correction', 'Correction', kind: TextKind.multiline, initial: c.str('correction')),
          TextSpec('resampleNotes', 'Re-sample notes', kind: TextKind.multiline, initial: c.str('resampleNotes')),
          TextSpec('sopNote', 'SOP change', kind: TextKind.multiline, initial: c.str('sopNote')),
        ],
        onSubmit: (v) => SessionScope.api(context).post('/actions/updateComplaint', {'id': c.str('id'), 'fields': v}),
      ),
    );
  }
}

/// The monthly "one system to improve" focus from the web dashboard.
class MonthlyReviewForm extends StatelessWidget {
  const MonthlyReviewForm({super.key});

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now().toUtc().add(const Duration(hours: 5, minutes: 30));
    final month = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    return ErpForm(
      title: 'Monthly focus',
      intro: 'One system to improve this month, as on the web dashboard.',
      fields: [
        TextSpec('month', 'Month (yyyy-mm)', initial: month, required: true),
        const TextSpec('systemToImprove', 'System to improve'),
        const TextSpec('notes', 'Notes', kind: TextKind.multiline),
      ],
      onSubmit: (v) async {
        await SessionScope.api(context).post('/actions/saveMonthlyReview', {'fields': v});
        if (context.mounted) showMessage(context, 'Monthly focus saved');
        return true;
      },
    );
  }
}

/// SOPs (category SOP) or other plant documents.
class DocumentsList extends StatelessWidget {
  const DocumentsList({super.key, required this.sops});
  final bool sops;

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: sops ? 'SOPs' : 'Documents',
      resource: 'documents',
      baseFilter: sops ? 'SOP' : 'OTHER',
      searchHint: 'Number, title or tag',
      empty: sops ? 'No SOPs yet' : 'No documents yet',
      newLabel: sops ? 'New SOP' : 'Upload',
      openNew: !canEdit(context, 'quality') ? null : (context) => openForm(context, DocumentForm(category: sops ? 'SOP' : 'OTHER')),
      openDetail: (r) => DocumentDetail(id: r.str('id')),
      tile: (context, d) => RowTile(
        leading: Icon(d.str('fileName').isEmpty ? Icons.description_outlined : Icons.attach_file),
        title: d.str('title'),
        subtitle: [d.str('number'), 'v${d.str('version')}', if (d.str('tag').isNotEmpty) d.str('tag'), f.date(d.strOrNull('updatedAt'))].join(' · '),
      ),
    );
  }
}

class DocumentDetail extends StatelessWidget {
  const DocumentDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return RecordScreen(
      title: 'Document',
      resource: 'documents',
      id: id,
      builder: (context, d, reload) => [
        HeaderCard(title: d.str('title'), lines: [
          '${d.str('number')} · version ${d.str('version')}${d.str('tag').isEmpty ? '' : ' · ${d.str('tag')}'}',
          'Updated ${f.date(d.strOrNull('updatedAt'))}${d.obj('uploadedBy').str('name').isEmpty ? '' : ' · by ${d.obj('uploadedBy').str('name')}'}',
        ]),
        if (d.str('bodyMd').isNotEmpty)
          Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const SectionTitle('Procedure'),
            Card(child: Padding(padding: const EdgeInsets.all(16), child: SelectableText(d.str('bodyMd')))),
          ]),
        InfoCard(title: 'Notes', rows: [('Notes', d.str('notes'))]),
        if (d.list('translations').isNotEmpty)
          ListCard(title: 'Translations', children: [
            for (final t in d.list('translations')) ListTile(dense: true, title: Text(t.str('title')), trailing: Text(t.str('locale'))),
          ]),
        ActionButtons([
          if (d.str('fileName').isNotEmpty)
            primaryButton('Open file', Icons.download_outlined, () => downloadAndShare(context, 'document', id)),
          if (canEdit(context, 'quality'))
            secondaryButton('Edit', Icons.edit_outlined, () async {
              final res = await openForm(context, DocumentForm(category: d.str('category'), existing: d));
              if (res != null) reload();
            }),
          if (canDelete(context))
            secondaryButton('Delete', Icons.delete_outline, () async {
              final res = await runErpAction(context, 'deletePlantDocument',
                  id: id,
                  confirmTitle: 'Delete ${d.str('title')}?',
                  confirmText: kDeleteNote,
                  danger: true,
                  confirmLabel: 'Delete',
                  done: 'Document deleted');
              if (res != null && context.mounted) Navigator.of(context).pop();
            }, danger: true),
        ]),
      ],
    );
  }
}

/// New or edited plant document / SOP, with an optional file.
class DocumentForm extends StatefulWidget {
  const DocumentForm({super.key, required this.category, this.existing});
  final String category;
  final Json? existing;

  @override
  State<DocumentForm> createState() => _DocumentFormState();
}

class _DocumentFormState extends State<DocumentForm> {
  late final _title = TextEditingController(text: widget.existing?.str('title') ?? '');
  late final _version = TextEditingController(text: widget.existing?.str('version') ?? '1.0');
  late final _notes = TextEditingController(text: widget.existing?.str('notes') ?? '');
  late final _body = TextEditingController(text: widget.existing?.str('bodyMd') ?? '');
  late String _tag = widget.existing?.str('tag') ?? '';
  PickedFile? _file;
  bool _busy = false;

  @override
  void dispose() {
    _title.dispose();
    _version.dispose();
    _notes.dispose();
    _body.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) return showMessage(context, 'Enter a title');
    final e = widget.existing;
    if (e == null && widget.category == 'OTHER' && _file == null) return showMessage(context, 'Choose a file to upload');
    setState(() => _busy = true);
    final fields = {
      'category': widget.category,
      'title': _title.text.trim(),
      'version': _version.text.trim(),
      'tag': _tag,
      'notes': _notes.text.trim(),
      'bodyMd': _body.text,
      if (e != null) 'flowchartMermaid': e.str('flowchartMermaid'),
    };
    final res = await runActionWithFiles(context, e == null ? 'createPlantDocument' : 'updatePlantDocument',
        id: e?.str('id'), fields: fields, fileField: 'file', files: [?_file]);
    if (!mounted) return;
    setState(() => _busy = false);
    if (res != null) {
      showMessage(context, 'Saved');
      Navigator.of(context).pop(res);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sop = widget.category == 'SOP';
    return _withMeta(
      context,
      sop ? 'SOP' : 'Document',
      (meta) => Scaffold(
        appBar: AppBar(title: Text(widget.existing == null ? (sop ? 'New SOP' : 'Upload document') : 'Edit')),
        bottomNavigationBar: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving…' : 'Save')),
          ),
        ),
        body: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
          TextField(controller: _title, decoration: const InputDecoration(labelText: 'Title *')),
          const SizedBox(height: 14),
          TextField(controller: _version, decoration: const InputDecoration(labelText: 'Version')),
          const SizedBox(height: 14),
          DropdownButtonFormField<String>(
            initialValue: Meta.options(meta, 'documentTags').any((o) => o.$1 == _tag) ? _tag : '',
            decoration: const InputDecoration(labelText: 'Tag'),
            items: [for (final o in Meta.options(meta, 'documentTags')) DropdownMenuItem(value: o.$1, child: Text(o.$2))],
            onChanged: (v) => setState(() => _tag = v ?? ''),
          ),
          const SizedBox(height: 14),
          if (sop) ...[
            TextField(controller: _body, maxLines: 12, minLines: 6, decoration: const InputDecoration(labelText: 'Procedure (steps)')),
            const SizedBox(height: 14),
          ],
          TextField(controller: _notes, maxLines: 3, decoration: const InputDecoration(labelText: 'Notes')),
          const SizedBox(height: 14),
          Card(
            child: ListTile(
              leading: const Icon(Icons.attach_file),
              title: Text(_file?.name ?? (widget.existing?.str('fileName').isNotEmpty == true ? 'Replace file (${widget.existing!.str('fileName')})' : 'Choose file')),
              subtitle: const Text('PDF, photo or office file'),
              onTap: () async {
                final files = await NativeChannel.pickFiles();
                if (files.isNotEmpty) setState(() => _file = files.first);
              },
            ),
          ),
        ]),
      ),
    );
  }
}

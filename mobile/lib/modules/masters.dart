import 'package:material_ui/material_ui.dart';

import '../api/api_client.dart';
import '../api/session.dart';
import '../brand.dart';
import '../kit/actions.dart';
import '../kit/detail.dart';
import '../kit/form.dart';
import '../kit/meta.dart';
import '../kit/resource_list.dart';
import '../util/format.dart' as f;
import '../widgets/common.dart';
import 'common.dart';
import 'sales.dart';

Widget withMeta(BuildContext context, String title, Widget Function(Json meta) builder) => FutureBuilder<Json>(
      future: Meta.load(context),
      builder: (context, snap) => snap.hasData
          ? builder(snap.data!)
          : Scaffold(
              appBar: AppBar(title: Text(title)),
              body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
            ),
    );

String _n(Json j, String key) => j[key] == null ? '' : f.qty(j.numv(key));

// ---- Items -------------------------------------------------------------

class ItemsList extends StatelessWidget {
  const ItemsList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Items',
      resource: 'items',
      filters: const [
        ListFilter('All'),
        ListFilter('Finished', filter: 'FINISHED'),
        ListFilter('Traded', filter: 'TRADED'),
        ListFilter('Raw', filter: 'RAW'),
        ListFilter('Packing', filter: 'PACKING'),
        ListFilter('Inactive', status: 'inactive'),
      ],
      searchHint: 'Name or SKU',
      empty: 'No items match',
      newLabel: canEdit(context, 'masters') ? 'New item' : null,
      openNew: canEdit(context, 'masters') ? (context) => openForm(context, const ItemForm()) : null,
      openDetail: (r) => ItemDetail(id: r.str('id')),
      tile: (context, i) => RowTile(
        title: i.str('name'),
        subtitle: [i.str('sku'), f.titleCase(i.str('type')), if (i.obj('brand').str('name').isNotEmpty) i.obj('brand').str('name'), if (!i.boolv('isActive')) 'inactive']
            .join(' · '),
        trailing: i.numv('sellingPrice') > 0 ? f.rupees(i.numv('sellingPrice'), paise: true) : null,
      ),
    );
  }
}

class ItemForm extends StatelessWidget {
  const ItemForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return withMeta(
      context,
      'Item',
      (meta) => ErpForm(
        title: e == null ? 'New item' : 'Edit ${e.str('name')}',
        fields: [
          TextSpec('sku', 'SKU', initial: e?.str('sku') ?? '', required: true),
          TextSpec('name', 'Name', initial: e?.str('name') ?? '', required: true),
          SelectSpec('type', 'Type', options: Meta.options(meta, 'itemTypes'), initial: e?.str('type')),
          SelectSpec('unit', 'Unit', options: Meta.options(meta, 'units'), initial: e?.str('unit')),
          PickSpec('brandId', 'Brand',
              resource: 'brands', initialId: e?.obj('brand').strOrNull('id'), initialLabel: e?.obj('brand').str('name')),
          TextSpec('hsn', 'HSN code', initial: e?.str('hsn') ?? ''),
          SelectSpec('gstRate', 'GST rate', options: Meta.options(meta, 'gstRates'), initial: e == null ? '5' : f.qty(e.numv('gstRate'))),
          TextSpec('shelfLifeDays', 'Shelf life (days)', kind: TextKind.number, initial: e == null ? '30' : '${e.intv('shelfLifeDays')}'),
          TextSpec('reorderLevel', 'Reorder level', kind: TextKind.number, initial: e == null ? '0' : _n(e, 'reorderLevel')),
          TextSpec('sellingPrice', 'Selling price ₹', kind: TextKind.number, initial: e == null ? '0' : _n(e, 'sellingPrice')),
          TextSpec('purchasePrice', 'Purchase price ₹', kind: TextKind.number, initial: e == null ? '0' : _n(e, 'purchasePrice')),
          SelectSpec('lane', 'Product lane', options: Meta.options(meta, 'productLanes'), initial: e?.str('lane')),
          SelectSpec('tier', 'SKU tier', options: Meta.options(meta, 'skuTiers'), initial: e?.str('tier')),
          SelectSpec('packType', 'Pack type', options: Meta.options(meta, 'packTypes'), initial: e?.str('packType')),
          TextSpec('packSize', 'Pack size', initial: e?.str('packSize') ?? ''),
          CheckSpec('gateTaste', 'Gate: taste approved', initial: e?.boolv('gateTaste') ?? false),
          CheckSpec('gateCost', 'Gate: cost known', initial: e?.boolv('gateCost') ?? false),
          CheckSpec('gateMargin', 'Gate: margin OK', initial: e?.boolv('gateMargin') ?? false),
          CheckSpec('gateProduction', 'Gate: production repeatable', initial: e?.boolv('gateProduction') ?? false),
          CheckSpec('gatePackaging', 'Gate: packaging ready', initial: e?.boolv('gatePackaging') ?? false),
          CheckSpec('gateShelfLife', 'Gate: shelf life tested', initial: e?.boolv('gateShelfLife') ?? false),
          CheckSpec('gateAcceptance', 'Gate: customer acceptance', initial: e?.boolv('gateAcceptance') ?? false),
          CheckSpec('gateRepeat', 'Gate: repeat orders', initial: e?.boolv('gateRepeat') ?? false),
          CheckSpec('isActive', 'Active', initial: e?.boolv('isActive') ?? true, asString: true),
        ],
        onSubmit: (v) {
          final api = SessionScope.api(context);
          final fields = {...v, 'activeFlag': '1'};
          return e == null
              ? api.post('/actions/createItem', {'fields': fields})
              : api.post('/actions/updateItem', {'id': e.str('id'), 'fields': fields});
        },
      ),
    );
  }
}

class ItemDetail extends StatelessWidget {
  const ItemDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    final manage = canEdit(context, 'masters');
    final catalog = canEdit(context, 'catalog');
    return RecordScreen(
      title: 'Item',
      resource: 'items',
      id: id,
      builder: (context, i, reload) {
        final unit = i.str('unit');
        final label = i.obj('label');
        return [
          HeaderCard(title: i.str('name'), lines: [
            '${i.str('sku')} · ${f.titleCase(i.str('type'))} · $unit',
            if (i.obj('brand').str('name').isNotEmpty) 'Brand ${i.obj('brand').str('name')}',
            if (!i.boolv('isActive')) 'Inactive',
          ]),
          InfoCard(title: 'Details', rows: [
            ('HSN', i.str('hsn')),
            ('GST', '${f.qty(i.numv('gstRate'))}%'),
            ('Shelf life', '${i.intv('shelfLifeDays')} days'),
            ('Reorder level', f.qty(i.numv('reorderLevel'), unit)),
            ('Selling price', f.rupees(i.numv('sellingPrice'), paise: true)),
            ('Purchase price', f.rupees(i.numv('purchasePrice'), paise: true)),
            ('Lane', i.str('lane') == 'NONE' ? '' : f.titleCase(i.str('lane'))),
            ('Tier', i.str('tier') == 'NONE' ? '' : f.titleCase(i.str('tier'))),
            ('Pack', [if (i.str('packType') != 'NONE') f.titleCase(i.str('packType')), i.str('packSize')].where((s) => s.isNotEmpty).join(' · ')),
            ('Recipe', i.obj('recipeOutput').str('name')),
          ]),
          if (isFinance(context) || canView(context, 'catalog'))
            InfoCard(title: 'Costing and channel rates', rows: [
              ('Mfg cost', i.numv('mfgCost') > 0 ? f.rupees(i.numv('mfgCost'), paise: true) : ''),
              ('USP', i.numv('usp') > 0 ? f.rupees(i.numv('usp'), paise: true) : ''),
              ('B2B', i.numv('rateB2b') > 0 ? f.rupees(i.numv('rateB2b'), paise: true) : ''),
              ('Wholesale', i.numv('rateWholesale') > 0 ? f.rupees(i.numv('rateWholesale'), paise: true) : ''),
              ('Distributor', i.numv('rateDistributor') > 0 ? f.rupees(i.numv('rateDistributor'), paise: true) : ''),
              ('MRP', i.numv('rateMrp') > 0 ? f.rupees(i.numv('rateMrp'), paise: true) : ''),
            ]),
          if (label.isNotEmpty)
            InfoCard(title: 'Label', rows: [
              ('Veg / non-veg', f.titleCase(label.str('vegNonVeg'))),
              ('Ingredients', label.str('ingredientStatement')),
              ('Allergens', label.str('allergens')),
              ('Net quantity', label.str('netQuantity')),
            ]),
          ActionButtons([
            if (manage)
              primaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, ItemForm(existing: i));
                if (res != null) reload();
              }),
            if (catalog)
              secondaryButton('Costing', Icons.currency_rupee, () async {
                final res = await openForm(context, CostingForm(item: i));
                if (res != null) reload();
              }),
            if (catalog && (i.str('type') == 'FINISHED' || i.str('type') == 'TRADED'))
              secondaryButton('Label', Icons.label_outline, () async {
                final res = await openForm(context, LabelForm(item: i));
                if (res != null) reload();
              }),
            if (manage)
              secondaryButton(i.boolv('isActive') ? 'Deactivate' : 'Activate', Icons.power_settings_new, () async {
                final res = await runErpAction(context, 'setItemActive',
                    id: id, active: !i.boolv('isActive'), confirmTitle: '${i.boolv('isActive') ? 'Deactivate' : 'Activate'} ${i.str('name')}?');
                if (res != null) reload();
              }),
          ]),
        ];
      },
    );
  }
}

/// Product costing: mfg cost, USP and channel rates (overrides as %; empty uses company markups).
class CostingForm extends StatelessWidget {
  const CostingForm({super.key, required this.item});
  final Json item;

  @override
  Widget build(BuildContext context) {
    final i = item;
    String pct(String k) => i[k] == null ? '' : f.qty(i.numv(k));
    return ErpForm(
      title: 'Costing · ${i.str('name')}',
      intro: 'Turn on "Use suggested rates" to fill the rates from the mfg cost and the company markups, as on the web.',
      fields: [
        TextSpec('mfgCost', 'Mfg cost ₹ per ${i.str('unit')}', kind: TextKind.number, initial: _n(i, 'mfgCost')),
        const SelectSpec('mfgCostSource', 'Cost source',
            options: [('MANUAL', 'Manual'), ('RECIPE', 'From recipe'), ('LAST_BATCH', 'Last batch')], initial: 'MANUAL'),
        const CheckSpec('applySuggested', 'Use suggested rates'),
        TextSpec('usp', 'USP ₹', kind: TextKind.number, initial: _n(i, 'usp')),
        TextSpec('rateB2b', 'B2B rate ₹', kind: TextKind.number, initial: _n(i, 'rateB2b')),
        TextSpec('rateWholesale', 'Wholesale rate ₹', kind: TextKind.number, initial: _n(i, 'rateWholesale')),
        TextSpec('rateDistributor', 'Distributor rate ₹', kind: TextKind.number, initial: _n(i, 'rateDistributor')),
        TextSpec('rateMrp', 'MRP ₹', kind: TextKind.number, initial: _n(i, 'rateMrp')),
        TextSpec('overrideB2bPct', 'B2B markup override %', kind: TextKind.number, initial: pct('overrideB2bPct')),
        TextSpec('overrideWholesalePct', 'Wholesale markup override %', kind: TextKind.number, initial: pct('overrideWholesalePct')),
        TextSpec('overrideDistributorPct', 'Distributor markup override %', kind: TextKind.number, initial: pct('overrideDistributorPct')),
        TextSpec('overrideMrpPct', 'MRP markup override %', kind: TextKind.number, initial: pct('overrideMrpPct')),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/saveItemCosting', {'id': i.str('id'), 'fields': v}),
    );
  }
}

/// FSSAI pack label: ingredients, allergens and nutrition per 100 g and per serve.
class LabelForm extends StatelessWidget {
  const LabelForm({super.key, required this.item});
  final Json item;

  static const _nutrients = [
    ('energyKcal', 'Energy (kcal)'),
    ('energyKj', 'Energy (kJ)'),
    ('protein', 'Protein (g)'),
    ('carb', 'Carbohydrate (g)'),
    ('sugars', 'Total sugars (g)'),
    ('fat', 'Total fat (g)'),
    ('satFat', 'Saturated fat (g)'),
    ('transFat', 'Trans fat (g)'),
    ('fibre', 'Fibre (g)'),
    ('sodium', 'Sodium (mg)'),
  ];

  @override
  Widget build(BuildContext context) {
    final l = item.obj('label');
    final ingredients = l.list('ingredientLines');
    return ErpForm(
      title: 'Label · ${item.str('name')}',
      intro: ingredients.isEmpty
          ? null
          : 'Ingredient lines from the web stay as they are: ${ingredients.map((x) => x.str('name')).join(', ')}.',
      fields: [
        SelectSpec('vegNonVeg', 'Veg mark',
            options: const [('NA', 'Not set'), ('VEG', 'Veg (green dot)'), ('NON_VEG', 'Non-veg (brown dot)')],
            initial: l.str('vegNonVeg').isEmpty ? 'NA' : l.str('vegNonVeg')),
        TextSpec('ingredientStatement', 'Ingredient statement', kind: TextKind.multiline, initial: l.str('ingredientStatement')),
        TextSpec('allergens', 'Allergens', initial: l.str('allergens')),
        TextSpec('containsMayContain', 'Contains / may contain', initial: l.str('containsMayContain')),
        TextSpec('claims', 'Claims', initial: l.str('claims')),
        TextSpec('netQuantity', 'Net quantity', initial: l.str('netQuantity')),
        TextSpec('servingSize', 'Serving size', initial: l.str('servingSize')),
        TextSpec('servingsPerPack', 'Servings per pack', initial: l.str('servingsPerPack')),
        for (final n in _nutrients) TextSpec('${n.$1}100', '${n.$2} per 100 g', kind: TextKind.number, initial: _n(l, '${n.$1}100')),
        for (final n in _nutrients) TextSpec('${n.$1}Serve', '${n.$2} per serve', kind: TextKind.number, initial: _n(l, '${n.$1}Serve')),
      ],
      onSubmit: (v) => SessionScope.api(context).post('/actions/saveItemLabel', {
        'id': item.str('id'),
        'fields': {
          ...v,
          // Keep the ingredient lines the web saved (the action replaces them with what is sent).
          'ingName[]': [for (final x in ingredients) x.str('name')],
          'ingPct[]': [for (final x in ingredients) x['qtyPct'] == null ? '' : f.qty(x.numv('qtyPct'))],
        },
      }),
    );
  }
}

// ---- Parties -------------------------------------------------------------

class PartiesList extends StatelessWidget {
  const PartiesList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Parties',
      resource: 'parties',
      filters: const [
        ListFilter('All'),
        ListFilter('Customers', filter: 'CUSTOMER'),
        ListFilter('Suppliers', filter: 'SUPPLIER'),
        ListFilter('Inactive', status: 'inactive'),
      ],
      searchHint: 'Name, phone, city or GSTIN',
      empty: 'No parties match',
      newLabel: canEdit(context, 'masters') ? 'New party' : null,
      openNew: canEdit(context, 'masters') ? (context) => openForm(context, const PartyForm()) : null,
      openDetail: (r) => PartyDetail(id: r.str('id')),
      tile: (context, p) => RowTile(
        title: p.str('name'),
        subtitle: [
          f.titleCase(p.str('kind')),
          if (p.str('lifecycle') == 'PROSPECT') 'prospect',
          p.str('city'),
          p.str('phone'),
          if (!p.boolv('isActive')) 'inactive',
        ].where((s) => s.isNotEmpty).join(' · '),
      ),
    );
  }
}

class PartyForm extends StatelessWidget {
  const PartyForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return withMeta(
      context,
      'Party',
      (meta) {
        final states = Meta.options(meta, 'states');
        final stateValue = e == null || e.str('stateCode').isEmpty ? null : '${e.str('stateCode')}|${e.str('state')}';
        return ErpForm(
          title: e == null ? 'New party' : 'Edit ${e.str('name')}',
          fields: [
            TextSpec('name', 'Name', initial: e?.str('name') ?? '', required: true),
            SelectSpec('kind', 'Kind', options: partyKinds, initial: e?.str('kind') ?? 'CUSTOMER'),
            SelectSpec('channel', 'Channel (customers)', options: channels, initial: e?.strOrNull('channel') ?? 'B2B'),
            SelectSpec('cluster', 'Buyer cluster', options: Meta.options(meta, 'buyerClusters'), initial: e?.str('cluster')),
            SelectSpec('lifecycle', 'Stage', options: Meta.options(meta, 'partyLifecycles'), initial: e?.str('lifecycle') ?? 'CUSTOMER'),
            TextSpec('phone', 'Phone', kind: TextKind.phone, initial: e?.str('phone') ?? ''),
            TextSpec('email', 'Email', kind: TextKind.email, initial: e?.str('email') ?? ''),
            TextSpec('gstin', 'GSTIN', initial: e?.str('gstin') ?? ''),
            TextSpec('billingAddress', 'Billing address', kind: TextKind.multiline, initial: e?.str('billingAddress') ?? ''),
            TextSpec('shippingAddress', 'Shipping address', kind: TextKind.multiline, initial: e?.str('shippingAddress') ?? ''),
            TextSpec('city', 'City', initial: e?.str('city') ?? ''),
            SelectSpec('state', 'State', options: states, initial: stateValue ?? states.firstWhere((s) => s.$1.startsWith('27|'), orElse: () => states.first).$1),
            TextSpec('pincode', 'PIN code', kind: TextKind.number, initial: e?.str('pincode') ?? ''),
            TextSpec('creditLimit', 'Credit limit ₹', kind: TextKind.number, initial: e == null ? '0' : _n(e, 'creditLimit')),
            TextSpec('paymentTermsDays', 'Payment terms (days)', kind: TextKind.number, initial: e == null ? '30' : '${e.intv('paymentTermsDays')}'),
            TextSpec('reorderCycleDays', 'Reorder cycle (days)', kind: TextKind.number, initial: e == null ? '30' : '${e.intv('reorderCycleDays')}'),
            DateSpec('nextReorderDate', 'Next reorder date', initial: e?.strOrNull('nextReorderDate'), allowEmpty: true),
            CheckSpec('supplierActive', 'Active supplier', initial: e?.boolv('isActive') ?? true, asString: true),
            TextSpec('lostReason', 'Lost reason (inactive customers)', initial: e?.str('lostReason') ?? ''),
          ],
          onSubmit: (v) {
            final api = SessionScope.api(context);
            return e == null
                ? api.post('/actions/createParty', {'fields': v})
                : api.post('/actions/updateParty', {'id': e.str('id'), 'fields': v});
          },
        );
      },
    );
  }
}

class PartyDetail extends StatelessWidget {
  const PartyDetail({super.key, required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    final manage = canEdit(context, 'masters');
    final sales = canView(context, 'sales');
    final salesEdit = canEdit(context, 'sales');
    return RecordScreen(
      title: 'Party',
      resource: 'parties',
      id: id,
      builder: (context, p, reload) {
        final customer = p.str('kind') != 'SUPPLIER';
        return [
          HeaderCard(title: p.str('name'), lines: [
            if (!p.boolv('isActive')) 'Inactive',
            [f.titleCase(p.str('kind')), if (p.strOrNull('channel') != null) p.str('channel'), f.titleCase(p.str('lifecycle'))].join(' · '),
            [p.str('city'), p.str('state')].where((s) => s.isNotEmpty).join(', '),
          ], children: [
            contactButtons(p.str('phone')),
          ]),
          InfoCard(title: 'Details', rows: [
            ('GSTIN', p.str('gstin')),
            ('Email', p.str('email')),
            ('Billing', p.str('billingAddress')),
            ('Shipping', p.str('shippingAddress')),
            ('PIN', p.str('pincode')),
            if (customer) ('Credit limit', p.numv('creditLimit') > 0 ? f.rupees(p.numv('creditLimit')) : 'No limit'),
            if (customer) ('Outstanding', f.rupees(p.numv('outstanding'), paise: true)),
            ('Payment terms', '${p.intv('paymentTermsDays')} days'),
            if (customer) ('Next reorder', f.date(p.strOrNull('nextReorderDate'))),
            if (customer) ('Last order', f.date(p.strOrNull('lastOrderAt'))),
            ('Lost reason', p.str('lostReason')),
          ]),
          if (customer)
            ListCard(title: 'Recent invoices', children: [
              for (final i in p.list('invoices'))
                ListTile(
                  dense: true,
                  title: Text(i.str('number')),
                  subtitle: Text(f.date(i.strOrNull('date'))),
                  trailing: Text(f.rupees(i.numv('total'))),
                  onTap: sales ? () => push(context, InvoiceDetail(id: i.str('id'))) : null,
                ),
            ]),
          if (customer)
            ListCard(title: 'Recent orders', children: [
              for (final o in p.list('salesOrders'))
                ListTile(
                  dense: true,
                  title: Text(o.str('number')),
                  subtitle: Text('${f.titleCase(o.str('kind'))} · ${f.date(o.strOrNull('date'))}'),
                  trailing: StatusPill(o.str('status')),
                  onTap: sales ? () => push(context, SalesOrderDetail(id: o.str('id'))) : null,
                ),
            ]),
          ActionButtons([
            if (customer && salesEdit)
              primaryButton('New order', Icons.add_shopping_cart, () async {
                final res = await openForm(context, SalesOrderForm(existing: null, kind: 'COMMERCIAL'));
                if (res is Json && context.mounted) await push(context, SalesOrderDetail(id: res.str('id')));
                reload();
              }),
            if (customer && salesEdit)
              secondaryButton('Repeat last order', Icons.replay, () async {
                final res = await runErpAction(context, 'repeatLastOrder',
                    id: id, confirmTitle: 'Repeat the last order for ${p.str('name')}?');
                if (res != null && context.mounted) await push(context, SalesOrderDetail(id: res.str('id')));
                reload();
              }),
            if (manage)
              secondaryButton('Edit', Icons.edit_outlined, () async {
                final res = await openForm(context, PartyForm(existing: p));
                if (res != null) reload();
              }),
            if (manage)
              secondaryButton(p.boolv('isActive') ? 'Deactivate' : 'Activate', Icons.power_settings_new, () async {
                final res = await runErpAction(context, 'setPartyActive',
                    id: id, active: !p.boolv('isActive'), confirmTitle: '${p.boolv('isActive') ? 'Deactivate' : 'Activate'} ${p.str('name')}?');
                if (res != null) reload();
              }),
          ]),
        ];
      },
    );
  }
}

// ---- Brands (patty manufacturing and distributorship) ----------------------

class BrandsList extends StatelessWidget {
  const BrandsList({super.key, required this.division});
  final String division;

  @override
  Widget build(BuildContext context) {
    final mfg = division == 'MANUFACTURING';
    return ResourceList(
      title: mfg ? 'Manufacturing brands' : 'Distribution brands',
      resource: 'brands',
      baseFilter: division,
      searchHint: 'Brand name',
      empty: 'No brands yet',
      newLabel: isFinance(context) ? 'New brand' : null,
      openNew: isFinance(context) ? (context) => openForm(context, BrandForm(division: division)) : null,
      openDetail: isFinance(context) ? (r) => BrandForm(division: division, existing: r) : null,
      tile: (context, b) => RowTile(
        title: b.str('name'),
        subtitle: [
          if (b.str('code').isNotEmpty) b.str('code'),
          if (b.obj('principal').str('name').isNotEmpty) 'principal ${b.obj('principal').str('name')}',
          '${b.obj('_count').intv('items')} items',
          if (!b.boolv('isActive')) 'inactive',
        ].join(' · '),
      ),
    );
  }
}

class BrandForm extends StatelessWidget {
  const BrandForm({super.key, required this.division, this.existing});
  final String division;
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'New brand' : 'Edit ${e.str('name')}',
      fields: [
        TextSpec('name', 'Brand name', initial: e?.str('name') ?? '', required: true),
        TextSpec('code', 'Code', initial: e?.str('code') ?? ''),
        if (division == 'DISTRIBUTION')
          PickSpec('principalId', 'Principal (supplier)',
              resource: 'parties',
              filter: 'SUPPLIER',
              initialId: e?.obj('principal').strOrNull('id'),
              initialLabel: e?.obj('principal').str('name')),
        TextSpec('notes', 'Notes', kind: TextKind.multiline, initial: e?.str('notes') ?? ''),
      ],
      onSubmit: (v) async {
        final api = SessionScope.api(context);
        if (e == null) return api.post('/actions/createBrand', {'id': division, 'fields': v});
        await api.post('/actions/updateBrand', {'id': e.str('id'), 'fields': v});
        return true;
      },
    );
  }
}

// ---- Website catalog --------------------------------------------------------

class WebsiteCatalogList extends StatelessWidget {
  const WebsiteCatalogList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Website catalog',
      resource: 'items',
      baseFilter: 'FINISHED',
      filters: const [ListFilter('Active'), ListFilter('Inactive', status: 'inactive')],
      searchHint: 'Name or SKU',
      empty: 'No products',
      newLabel: 'New product',
      openNew: !canEdit(context, 'catalog') ? null : (context) => openForm(context, const WebsiteProductForm()),
      openDetail: (r) => _CatalogLoader(id: r.str('id')),
      tile: (context, i) => RowTile(title: i.str('name'), subtitle: i.str('sku'), trailing: f.rupees(i.numv('sellingPrice'), paise: true)),
    );
  }
}

class _CatalogLoader extends StatelessWidget {
  const _CatalogLoader({required this.id});
  final String id;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Json>(
      future: SessionScope.api(context).get('/r/items/$id'),
      builder: (context, snap) => snap.hasData
          ? WebsiteProductForm(existing: snap.data!.obj('row'))
          : Scaffold(
              appBar: AppBar(title: const Text('Website product')),
              body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
            ),
    );
  }
}

class WebsiteProductForm extends StatelessWidget {
  const WebsiteProductForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return withMeta(
      context,
      'Website product',
      (meta) => ErpForm(
        title: e == null ? 'New website product' : e.str('name'),
        intro: 'Products here are finished items shown on yatharthafoods.in.',
        fields: [
          TextSpec('sku', 'SKU', initial: e?.str('sku') ?? '', required: true),
          TextSpec('name', 'Name', initial: e?.str('name') ?? '', required: true),
          SelectSpec('unit', 'Unit', options: Meta.options(meta, 'units'), initial: e?.str('unit') ?? 'pcs'),
          TextSpec('usp', 'USP / price ₹', kind: TextKind.number, initial: e == null ? '' : _n(e, 'usp')),
          TextSpec('sellingPrice', 'Selling price ₹ (when no USP)', kind: TextKind.number, initial: e == null ? '' : _n(e, 'sellingPrice')),
          TextSpec('rateB2b', 'B2B rate ₹', kind: TextKind.number, initial: e == null ? '' : _n(e, 'rateB2b')),
          SelectSpec('lane', 'Product lane', options: Meta.options(meta, 'productLanes'), initial: e?.str('lane')),
          SelectSpec('tier', 'SKU tier', options: Meta.options(meta, 'skuTiers'), initial: e?.str('tier')),
          SelectSpec('packType', 'Pack type', options: Meta.options(meta, 'packTypes'), initial: e?.str('packType')),
          TextSpec('packSize', 'Pack size', initial: e?.str('packSize') ?? ''),
          TextSpec('hsn', 'HSN code', initial: e?.str('hsn') ?? ''),
          SelectSpec('gstRate', 'GST rate', options: Meta.options(meta, 'gstRates'), initial: e == null ? '5' : f.qty(e.numv('gstRate'))),
          TextSpec('shelfLifeDays', 'Shelf life (days)', kind: TextKind.number, initial: e == null ? '30' : '${e.intv('shelfLifeDays')}'),
          SelectSpec('vegNonVeg', 'Veg mark',
              options: const [('NA', 'Auto'), ('VEG', 'Veg'), ('NON_VEG', 'Non-veg')],
              initial: e?.obj('label').str('vegNonVeg').isNotEmpty == true ? e!.obj('label').str('vegNonVeg') : 'NA'),
          TextSpec('servingsPerPack', 'Servings per pack', initial: e?.obj('label').str('servingsPerPack') ?? ''),
          TextSpec('websiteDescription', 'Website description', kind: TextKind.multiline, initial: e?.str('websiteDescription') ?? ''),
          CheckSpec('isActive', 'Show on website (active)', initial: e?.boolv('isActive') ?? true, asString: true),
        ],
        onSubmit: (v) {
          final api = SessionScope.api(context);
          final fields = {...v, 'activeFlag': '1'};
          return e == null
              ? api.post('/actions/createWebsiteCatalogProduct', {'fields': fields})
              : api.post('/actions/updateWebsiteCatalogProduct', {'id': e.str('id'), 'fields': fields});
        },
      ),
    );
  }
}

// ---- Settings (Super Admin) -------------------------------------------------

class CompanySettingsScreen extends StatelessWidget {
  const CompanySettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Json>>(
      future: Future.wait([SessionScope.api(context).get('/r/company/default'), Meta.load(context)]),
      builder: (context, snap) {
        if (!snap.hasData) {
          return Scaffold(
            appBar: AppBar(title: const Text('Company settings')),
            body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
          );
        }
        final c = snap.data![0].obj('row');
        final states = Meta.options(snap.data![1], 'states');
        return ErpForm(
          title: 'Company settings',
          intro: 'Used on every GST invoice and challan.',
          fields: [
            TextSpec('name', 'Trade name', initial: c.str('name'), required: true),
            TextSpec('legalName', 'Legal name', initial: c.str('legalName'), required: true),
            CheckSpec('gstEnabled', 'GST registered (charge GST)', initial: c.boolv('gstEnabled')),
            TextSpec('gstin', 'GSTIN', initial: c.str('gstin')),
            TextSpec('fssai', 'FSSAI licence', initial: c.str('fssai'), required: true),
            TextSpec('address', 'Address', kind: TextKind.multiline, initial: c.str('address'), required: true),
            TextSpec('city', 'City', initial: c.str('city'), required: true),
            SelectSpec('state', 'State', options: states, initial: '${c.str('stateCode')}|${c.str('state')}'),
            TextSpec('pincode', 'PIN code', initial: c.str('pincode'), required: true),
            TextSpec('phone', 'Phone', kind: TextKind.phone, initial: c.str('phone')),
            TextSpec('email', 'Email', kind: TextKind.email, initial: c.str('email')),
            TextSpec('bankName', 'Bank name', initial: c.str('bankName')),
            TextSpec('bankAccount', 'Bank account', initial: c.str('bankAccount')),
            TextSpec('ifsc', 'IFSC', initial: c.str('ifsc')),
          ],
          onSubmit: (v) async {
            await SessionScope.api(context).post('/actions/saveCompany', {'fields': v});
            if (context.mounted) showMessage(context, 'Settings saved');
            return true;
          },
        );
      },
    );
  }
}

class CostingDefaultsScreen extends StatelessWidget {
  const CostingDefaultsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<Json>(
      future: SessionScope.api(context).get('/r/company/default'),
      builder: (context, snap) {
        if (!snap.hasData) {
          return Scaffold(
            appBar: AppBar(title: const Text('Costing markups')),
            body: snap.hasError ? ErrorView(message: snap.error.toString()) : const Center(child: CircularProgressIndicator()),
          );
        }
        final c = snap.data!.obj('row');
        return ErpForm(
          title: 'Costing markups',
          intro: 'Default markups over mfg cost for suggested channel rates.',
          fields: [
            TextSpec('markupWholesalePct', 'Wholesale markup %', kind: TextKind.number, initial: _n(c, 'markupWholesalePct')),
            TextSpec('markupDistributorPct', 'Distributor markup %', kind: TextKind.number, initial: _n(c, 'markupDistributorPct')),
            TextSpec('markupMrpPct', 'MRP markup %', kind: TextKind.number, initial: _n(c, 'markupMrpPct')),
          ],
          onSubmit: (v) async {
            await SessionScope.api(context).post('/actions/saveCostingDefaults', {'fields': v});
            if (context.mounted) showMessage(context, 'Markups saved');
            return true;
          },
        );
      },
    );
  }
}

class UsersList extends StatelessWidget {
  const UsersList({super.key});

  @override
  Widget build(BuildContext context) {
    return ResourceList(
      title: 'Users',
      resource: 'users',
      searchable: false,
      empty: 'No users',
      newLabel: 'New user',
      openNew: (context) => openForm(context, const UserForm()),
      openDetail: (r) => UserForm(existing: r),
      tile: (context, u) => RowTile(
        leading: CircleAvatar(
          backgroundColor: u.boolv('active') ? Brand.orange : Brand.graphiteSoft,
          child: Text(u.str('name').isEmpty ? '?' : u.str('name')[0].toUpperCase(), style: const TextStyle(color: Colors.white)),
        ),
        title: u.str('name'),
        subtitle: '${u.str('email')} · ${_roleLabel(u.str('role'))}${u.boolv('active') ? '' : ' · inactive'}',
      ),
    );
  }
}

String _roleLabel(String role) => roles.firstWhere((r) => r.$1 == role, orElse: () => (role, f.titleCase(role))).$2;

const _accessLevels = [('none', 'No access'), ('view', 'View'), ('edit', 'Add & edit')];

String _level(Json? user, String area) {
  final access = user?['access'];
  final v = access is Map ? access[area] : null;
  return v == 'view' || v == 'edit' ? v as String : 'none';
}

/// Create a staff account, or change a user's name, role, sections, active flag or password.
class UserForm extends StatelessWidget {
  const UserForm({super.key, this.existing});
  final Json? existing;

  @override
  Widget build(BuildContext context) {
    final e = existing;
    return ErpForm(
      title: e == null ? 'New user' : e.str('name'),
      intro: e == null ? 'Give the person their email and password yourself; the app does not send it.' : null,
      fields: [
        TextSpec('name', 'Name', initial: e?.str('name') ?? '', required: true),
        if (e == null) const TextSpec('email', 'Email', kind: TextKind.email, required: true),
        SelectSpec('role', 'Role', options: roles, initial: e?.str('role') ?? 'STAFF',
            help: 'Limited staff see only the sections you open for them below.'),
        // Same fields as the web's Staff & users page: access.<section> = none, view or edit.
        for (final (key, label, hint) in kAreas)
          SelectSpec(
            'access.$key',
            label,
            help: hint,
            showWhen: const ('role', 'LIMITED'),
            options: key == 'reports' ? const [('none', 'No access'), ('view', 'View')] : _accessLevels,
            initial: _level(e, key),
          ),
        if (e != null) CheckSpec('active', 'Active', initial: e.boolv('active'), asString: true),
        TextSpec('password', e == null ? 'Password' : 'New password (leave empty to keep)', kind: TextKind.password, required: e == null),
      ],
      onSubmit: (v) async {
        if (v['role'] == 'LIMITED' && kAreas.every((a) => v['access.${a.$1}'] == 'none')) {
          throw ApiException('Choose at least one section this person can open.');
        }
        final api = SessionScope.api(context);
        if (e == null) return api.post('/actions/createUser', {'fields': v});
        await api.post('/actions/updateUser', {'id': e.str('id'), 'fields': v});
        return true;
      },
    );
  }
}

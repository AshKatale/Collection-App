import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { AppText, Banner, Card, Empty, Field, Icon, Loading, ScreenHeader, confirm, toast, useDebounced } from '@/components/ui';
import { CustomerFormSheet } from '@/components/customer-form';
import { useT } from '@/context/settings';
import { deleteCustomerApi, getCollectors, getCustomers, ServerCustomer } from '@/api/endpoints';
import { useApi } from '@/hooks/data';
import { byAccount, errorMessage, formatMoney } from '@/lib/format';
import { syncNow, useSync } from '@/sync/engine';
import { usualOf } from '@/lib/types';
import { radius, useTheme } from '@/theme';

// Tab keys other than a collector id
const ALL = 'all';
const UNASSIGNED = 'unassigned';

const isUnassigned = (c: ServerCustomer) => !c.assignments?.length;
const inTab = (c: ServerCustomer, tab: string) => {
  if (tab === ALL) return true;
  if (tab === UNASSIGNED) return isUnassigned(c);
  return !!c.assignments?.some((a) => a.collectorId === tab);
};

export default function Customers() {
  const t = useT();
  const theme = useTheme();
  const { online } = useSync();
  const api = useApi('customers_all', getCustomers, [online]);
  const collectors = useApi('collectors_list', getCollectors, [online]);
  const [search, setSearch] = useState('');
  const q = useDebounced(search, 150);
  const [tab, setTab] = useState(ALL);
  const [form, setForm] = useState<{ open: boolean; item: ServerCustomer | null }>({ open: false, item: null });

  const nameOf = useMemo(() => new Map((collectors.data ?? []).map((c: any) => [c.id, c.name])), [collectors.data]);
  // One tab per collector (active ones, plus any inactive one that still has customers)
  const tabs = useMemo(() => {
    const customers = api.data ?? [];
    const shown = (collectors.data ?? [])
      .map((col: any) => ({ col, count: customers.filter((c) => inTab(c, col.id)).length }))
      .filter(({ col, count }) => col.isActive || count > 0)
      .sort((a, b) => a.col.name.localeCompare(b.col.name));
    // An admin may have two collectors with the same name: tell them apart by email
    const repeated = (name: string) => shown.filter((x) => x.col.name === name).length > 1;
    return [
      { key: ALL, label: t('All'), count: customers.length, active: false },
      ...shown.map(({ col, count }) => ({
        key: col.id as string,
        label: repeated(col.name) ? `${col.name} (${col.email})` : (col.name as string),
        count,
        active: !!col.isActive,
      })),
      { key: UNASSIGNED, label: t('Not assigned'), count: customers.filter(isUnassigned).length, active: false },
    ];
  }, [api.data, collectors.data, t]);
  const current = tabs.find((x) => x.key === tab) ?? tabs[0];

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (api.data ?? [])
      .filter((c) => inTab(c, current.key))
      .sort(byAccount)
      .filter((c) => !needle || String(c.accountNo).toLowerCase().includes(needle) || c.name.toLowerCase().includes(needle));
  }, [api.data, current.key, q]);

  const guard = () => {
    if (online) return true;
    toast.error(t('This needs an internet connection'));
    return false;
  };
  const refresh = async () => {
    await api.reload();
    void syncNow({ quiet: true }); // keep the Collect list on the phone in step
  };

  const remove = async (c: ServerCustomer) => {
    if (!guard()) return;
    if (!(await confirm({ title: t('Delete {name}?', { name: c.name }), message: t('Customers with history are archived, others are removed.'), confirmLabel: t('Delete'), cancelLabel: t('Cancel'), destructive: true }))) return;
    try {
      await deleteCustomerApi(c.id);
      toast.success(t('Customer removed'));
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <ScreenHeader
        title={t('Customers')}
        subtitle={`${api.data?.length ?? 0}`}
        back
        right={
          <Pressable onPress={() => (guard() ? setForm({ open: true, item: null }) : undefined)} hitSlop={10} accessibilityLabel="Add customer">
            <Icon name="user-plus" size={22} color="#fff" />
          </Pressable>
        }
      />
      {api.fromCache ? <Banner>{t('Offline: showing the last saved list')}</Banner> : null}
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 14, gap: 8, paddingBottom: 40 }}
        refreshing={false}
        onRefresh={refresh}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            {collectors.data?.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
                {tabs.map((x) => {
                  const on = x.key === current.key;
                  return (
                    <Pressable
                      key={x.key}
                      onPress={() => setTab(x.key)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.lg, borderWidth: 1, backgroundColor: on ? theme.primary : theme.card, borderColor: on ? theme.primary : theme.border }}
                    >
                      <AppText size={13} weight="semibold" color={on ? theme.onPrimary : theme.textMuted}>
                        {x.label} ({x.count})
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            <Field value={search} onChangeText={setSearch} placeholder={t('Search name or account no.')} />
          </View>
        }
        ListEmptyComponent={api.loading ? <Loading rows={6} /> : api.error ? <Empty icon="wifi-off" title={api.error} /> : <Empty icon="users" title={q.trim() ? t('No customers match.') : t('No customers yet')} />}
        renderItem={({ item: c }) => {
          const u = usualOf({ defaultSavings: c.defaultSavings ?? null, defaultLoan: c.defaultLoan ?? null, defaultInterest: c.defaultInterest ?? null, defaultDailyAmount: c.defaultDailyAmount ?? null });
          const sum = u.SAVINGS + u.LOAN + u.INTEREST;
          const collector = c.assignments?.[0] ? nameOf.get(c.assignments[0].collectorId) : null;
          return (
            <Card style={{ gap: 4, padding: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <AppText weight="bold" numberOfLines={1}>
                    {c.name}
                  </AppText>
                  <AppText size={12} color="textMuted">
                    #{c.accountNo}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </AppText>
                </View>
                <Pressable hitSlop={8} style={{ padding: 8 }} onPress={() => (guard() ? setForm({ open: true, item: c }) : undefined)}>
                  <Icon name="edit-2" size={18} color="textMuted" />
                </Pressable>
                <Pressable hitSlop={8} style={{ padding: 8 }} onPress={() => remove(c)}>
                  <Icon name="trash-2" size={18} color="danger" />
                </Pressable>
              </View>
              {/* the collector's name is only needed in the mixed "All" list */}
              {current.key === ALL || sum > 0 ? (
                <AppText size={12} color="textMuted">
                  {[
                    current.key === ALL ? (collector ? `${t('Collector')}: ${collector}` : t('Not assigned')) : null,
                    sum > 0 ? `${t('usual')} ${formatMoney(sum)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </AppText>
              ) : null}
            </Card>
          );
        }}
      />
      <CustomerFormSheet
        visible={form.open}
        initial={form.item as any}
        defaultCollectorId={current.active ? current.key : ''}
        onClose={() => setForm({ open: false, item: null })}
        onSaved={async () => {
          setForm({ open: false, item: null });
          toast.success(t('Customer saved'));
          await refresh();
        }}
      />
    </View>
  );
}

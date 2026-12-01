import React, { memo, useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { router, Stack } from 'expo-router';
import ReorderableList, { reorderItems, useReorderableDrag } from 'react-native-reorderable-list';
import { AppText, Banner, Button, Empty, Field, Icon, Loading, ScreenHeader, Sheet, confirm, toast } from '@/components/ui';
import { Select } from '@/components/select';
import { useAuth } from '@/context/auth';
import { useT } from '@/context/settings';
import { getCollectors, getSequenceApi, resetSequenceApi, saveSequenceApi } from '@/api/endpoints';
import { getLocalSequence, listCustomers, LocalCustomer, saveLocalSequence } from '@/db/repo';
import { errorMessage, formatDate } from '@/lib/format';
import { applySequence } from '@/lib/sequence';
import { localDataChanged, syncNow, useSync } from '@/sync/engine';
import { useTheme } from '@/theme';

const sameOrder = (a: LocalCustomer[], b: LocalCustomer[]) => a.length === b.length && a.every((c, i) => c.id === b[i].id);

const assignedTo = (c: LocalCustomer, collectorId: string) => {
  try {
    return (JSON.parse(c.collectorIds || '[]') as string[]).includes(collectorId);
  } catch {
    return false;
  }
};

/**
 * Arrange the order of the Collect screen: drag the handle, or tap a position number and type a new one.
 * Your own order works offline. Owners / admins can also arrange a collector's order (online).
 */
export default function Arrange() {
  const { user } = useAuth();
  const t = useT();
  const theme = useTheme();
  const { online } = useSync();
  const manager = user?.role !== 'COLLECTOR';
  const [collectors, setCollectors] = useState<{ id: string; name: string }[]>([]);
  const [targetId, setTargetId] = useState(user?.id ?? '');
  const own = targetId === user?.id;

  const [defaults, setDefaults] = useState<LocalCustomer[]>([]); // account-number order
  const [saved, setSaved] = useState<LocalCustomer[] | null>(null);
  const [order, setOrder] = useState<LocalCustomer[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [moving, setMoving] = useState<{ index: number; name: string } | null>(null);
  const [position, setPosition] = useState('');

  useEffect(() => {
    if (!manager || !online) return;
    getCollectors()
      .then((list) => setCollectors(list.filter((c: any) => c.isActive)))
      .catch(() => undefined);
  }, [manager, online]);

  useEffect(() => {
    let cancelled = false;
    setSaved(null);
    setError('');
    setNote('');
    (async () => {
      try {
        const all = await listCustomers();
        const list = own ? all : all.filter((c) => assignedTo(c, targetId));
        let ids: string[];
        if (own) ids = (await getLocalSequence()).ids;
        else {
          const res = await getSequenceApi(targetId);
          ids = res.customerIds;
          if (res.updatedAt && !cancelled) setNote(`${t('Last saved by')} ${res.updatedByName} · ${formatDate(res.updatedAt)}`);
        }
        if (cancelled) return;
        const arranged = applySequence(list, ids);
        setDefaults(list);
        setSaved(arranged);
        setOrder(arranged);
      } catch (e) {
        if (!cancelled) setError(errorMessage(e, t('Failed to load the order')));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [targetId, own, t]);

  const changed = saved !== null && !sameOrder(order, saved);

  const discardOk = useCallback(
    async () =>
      !changed ||
      confirm({ title: t('Discard your changes?'), message: t('The new order has not been saved.'), confirmLabel: t('Discard'), cancelLabel: t('Cancel'), destructive: true }),
    [changed, t]
  );
  const leave = useCallback(async () => {
    if (!(await discardOk())) return;
    if (router.canGoBack()) router.back();
    else router.replace('/collect' as any);
  }, [discardOk]);

  // Android's back button must ask too
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!changed) return false;
      void leave();
      return true;
    });
    return () => sub.remove();
  }, [changed, leave]);

  const move = (from: number, to: number) => setOrder((o) => reorderItems(o, from, Math.max(0, Math.min(o.length - 1, to))));

  const save = async () => {
    setBusy(true);
    try {
      const ids = order.map((c) => c.id);
      if (own) {
        await saveLocalSequence(ids);
        await localDataChanged();
        toast.success(online ? t('Order saved') : t('Order saved on this phone. It will sync when you are online.'));
      } else {
        await saveSequenceApi(ids, targetId);
        toast.success(t('Order saved'));
        void syncNow({ quiet: true });
      }
      if (router.canGoBack()) router.back();
      else router.replace('/collect' as any);
    } catch (e) {
      toast.error(errorMessage(e, t('Failed to save the order')));
    } finally {
      setBusy(false);
    }
  };

  const reset = async () => {
    const ok = await confirm({ title: t('Reset the order?'), message: t('Customers will be listed by account number again.'), confirmLabel: t('Reset'), cancelLabel: t('Cancel'), destructive: true });
    if (!ok) return;
    setBusy(true);
    try {
      if (own) {
        await saveLocalSequence([]);
        await localDataChanged();
      } else await resetSequenceApi(targetId);
      setSaved(defaults);
      setOrder(defaults);
      setNote('');
      toast.success(t('Order reset to account number'));
    } catch (e) {
      toast.error(errorMessage(e, t('Failed to save the order')));
    } finally {
      setBusy(false);
    }
  };

  const openMove = useCallback((index: number, name: string) => {
    setMoving({ index, name });
    setPosition('');
  }, []);
  const applyMove = () => {
    const n = Number.parseInt(position, 10);
    if (!moving || !(n >= 1 && n <= order.length)) return toast.error(t('Enter a position from 1 to {n}', { n: order.length }));
    move(moving.index, n - 1);
    setMoving(null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* swiping back would silently drop unsaved changes */}
      <Stack.Screen options={{ gestureEnabled: !changed }} />
      <ScreenHeader title={t('Arrange order')} back onBack={leave} />
      {!online && !own ? <Banner>{t('This needs an internet connection')}</Banner> : null}
      <View style={{ padding: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: theme.border }}>
        {manager ? (
          <Select
            label={t('Order of')}
            value={targetId}
            onChange={async (v) => {
              if (await discardOk()) setTargetId(v);
            }}
            options={[{ value: user?.id ?? '', label: t('Myself') }, ...collectors.map((c) => ({ value: c.id, label: c.name }))]}
          />
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button variant="outline" icon="rotate-ccw" title={t('Reset')} onPress={reset} disabled={busy || saved === null || (!own && !online)} />
          </View>
          <View style={{ flex: 1.4 }}>
            <Button icon="check" title={t('Save order')} onPress={save} loading={busy} disabled={!changed || (!own && !online)} />
          </View>
        </View>
        <AppText size={12} color="textMuted">
          {t('Drag ≡ to move a customer, or tap the number and type a new position.')}
          {note ? ` ${note}` : ''}
        </AppText>
      </View>

      {error ? (
        <Empty icon="wifi-off" title={error} />
      ) : saved === null ? (
        <Loading rows={7} />
      ) : (
        <ReorderableList
          data={order}
          keyExtractor={(c) => c.id}
          onReorder={({ from, to }) => move(from, to)}
          contentContainerStyle={{ paddingBottom: 40 }}
          style={{ flex: 1 }}
          ListEmptyComponent={<Empty icon="users" title={t('No customers yet')} />}
          renderItem={({ item, index }) => <Row id={item.id} name={item.name} accountNo={item.accountNo} index={index} onPosition={openMove} />}
        />
      )}

      <Sheet visible={!!moving} onClose={() => setMoving(null)} title={moving ? `${moving.index + 1}. ${moving.name}` : ''}>
        <Field label={t('Move to position (1 to {n})', { n: order.length })} value={position} onChangeText={(v) => setPosition(v.replace(/\D/g, ''))} keyboardType="number-pad" autoFocus onSubmitEditing={applyMove} />
        <Button title={t('Move')} onPress={applyMove} disabled={!position} />
      </Sheet>
    </View>
  );
}

const Row = memo(function Row({ name, accountNo, index, onPosition }: { id: string; name: string; accountNo: string; index: number; onPosition: (index: number, name: string) => void }) {
  const theme = useTheme();
  const drag = useReorderableDrag();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 14, paddingVertical: 6, backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      <Pressable onPressIn={drag} accessibilityLabel={`Drag ${name}`} style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
        <Icon name="menu" size={22} color="textMuted" />
      </Pressable>
      <Pressable
        onPress={() => onPosition(index, name)}
        accessibilityLabel={`Position ${index + 1}, change`}
        style={{ minWidth: 48, alignItems: 'center', paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: theme.border }}
      >
        <AppText weight="bold" size={14} color="primary" tabular>
          {index + 1}
        </AppText>
      </Pressable>
      <AppText weight="semibold" style={{ flex: 1 }} numberOfLines={1}>
        {name}
      </AppText>
      <AppText size={12} color="textMuted">
        #{accountNo}
      </AppText>
    </View>
  );
});

import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { api, qs } from '../../src/api';
import { C, Chips, Empty, ErrorText, Input, ListingCard, s, useMeta } from '../../src/ui';

export default function Search() {
  const meta = useMeta();
  const [filters, setFilters] = useState({ kind: '', commune: '', property_type: '', max_price: '', q: '', features: [] });
  const [showMore, setShowMore] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api(`/listings${qs({ ...filters, limit: 30 })}`));
    } catch (e) {
      setError(e);
    }
  }, [filters]);
  useEffect(() => {
    load();
  }, [load]);

  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));

  const header = (
    <View style={{ gap: 8, marginBottom: 8 }}>
      <Input placeholder="Rechercher (quartier, mot-clé…)" returnKeyType="search" onSubmitEditing={(e) => set({ q: e.nativeEvent.text })} />
      {meta && (
        <>
          <Chips options={[['', 'Toutes les offres'], ...Object.entries(meta.listing_kinds)]} value={filters.kind} onChange={(kind) => set({ kind })} />
          <Chips options={[['', 'Toutes communes'], ...Object.keys(meta.zones).map((c) => [c, c])]} value={filters.commune} onChange={(commune) => set({ commune })} />
          <Pressable onPress={() => setShowMore(!showMore)}>
            <Text style={{ color: C.primary, fontWeight: '600' }}>{showMore ? 'Moins de filtres ▲' : 'Plus de filtres ▼'}</Text>
          </Pressable>
          {showMore && (
            <>
              <Chips options={[['', 'Tous types'], ...Object.entries(meta.property_types)]} value={filters.property_type} onChange={(property_type) => set({ property_type })} />
              <Input placeholder="Loyer maximum (FCFA)" keyboardType="numeric" defaultValue={filters.max_price} onEndEditing={(e) => set({ max_price: e.nativeEvent.text })} />
              <Chips multiple options={Object.entries(meta.features)} value={filters.features} onChange={(features) => set({ features })} />
            </>
          )}
        </>
      )}
      <ErrorText error={error} />
      {data && <Text style={s.muted}>{data.total} résultat{data.total > 1 ? 's' : ''}</Text>}
    </View>
  );

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={{ padding: 16 }}
      data={data?.items || []}
      keyExtractor={(l) => String(l.id)}
      ListHeaderComponent={header}
      renderItem={({ item }) => <ListingCard l={item} meta={meta} />}
      ListEmptyComponent={data ? <Empty>Aucune offre pour ces critères.</Empty> : null}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    />
  );
}

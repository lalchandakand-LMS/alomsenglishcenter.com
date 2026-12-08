import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { NativeAdminInventory, NativeAdminOverview, getNativeAdminInventory, updateNativeAdminInventory } from './api';

type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onError: (message: string) => void };
const categories = ['Book Store', 'Apparel & T-Shirts', 'Stationery', 'Accessories', 'Other Store Products'];
const input = { backgroundColor: '#071426', color: '#fff', borderRadius: 9, borderWidth: 1, borderColor: '#304861', paddingHorizontal: 10, paddingVertical: 9, fontSize: 12 } as const;

export function NativeAdminInventoryScreen({ token, adminPinToken, overview, onError }: Props) {
  const products = overview.courses.filter((course) => categories.includes(course.category || ''));
  const [selectedId, setSelectedId] = useState(products[0]?.id || '');
  const [inventory, setInventory] = useState<NativeAdminInventory | null>(null);
  const [action, setAction] = useState<'stock_in' | 'stock_out' | 'set'>('set');
  const [quantity, setQuantity] = useState('0');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (!products.some((item) => item.id === selectedId)) setSelectedId(products[0]?.id || ''); }, [overview.courses, selectedId]);
  const load = async () => {
    if (!selectedId) { setInventory(null); return; }
    setLoading(true);
    try { setInventory(await getNativeAdminInventory(token, adminPinToken, selectedId)); }
    catch (error) { setInventory(null); onError(error instanceof Error ? error.message : 'Inventory history could not be loaded.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [selectedId, token, adminPinToken]);

  const save = async () => {
    const amount = Number(quantity);
    if (!Number.isSafeInteger(amount) || amount < 0 || (action !== 'set' && amount < 1)) {
      onError('পরিমাণ সঠিকভাবে লিখুন।'); return;
    }
    setSaving(true);
    try {
      await updateNativeAdminInventory(token, adminPinToken, selectedId, { action, quantity: amount, note: note.trim() });
      setQuantity('0'); setNote(''); await load();
    } catch (error) { onError(error instanceof Error ? error.message : 'Stock update করা যায়নি।'); }
    finally { setSaving(false); }
  };

  return (
    <View style={{ backgroundColor: '#10233b', borderWidth: 1, borderColor: '#29425e', borderRadius: 16, padding: 14, gap: 10 }}>
      <Text style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>Book Store & Inventory</Text>
      <Text style={{ color: '#91a5bd', fontSize: 10, lineHeight: 15 }}>শুধু বিদ্যমান Store Product category-এর পণ্যের stock update হবে। Stock Out কখনো available stock-এর বেশি হতে পারবে না।</Text>
      {!products.length && <Text style={{ color: '#91a5bd', fontSize: 10 }}>Store Product category-তে কোনো পণ্য নেই। আগে Course Management থেকে Store Product তৈরি করুন।</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {products.map((product) => (
          <Pressable key={product.id} onPress={() => setSelectedId(product.id)} style={{ padding: 8, borderRadius: 8, backgroundColor: selectedId === product.id ? '#c45a12' : '#263d59' }}>
            <Text style={{ color: '#fff', fontSize: 9, fontWeight: '800' }}>{product.title}</Text>
          </Pressable>
        ))}
      </View>
      {!!selectedId && <>
        {loading ? <ActivityIndicator color="#ff7900" /> : inventory && (
          <>
            <View style={{ backgroundColor: '#071426', borderRadius: 10, padding: 12 }}>
              <Text style={{ color: '#91a5bd', fontSize: 10 }}>Current stock</Text>
              <Text style={{ color: '#fff', fontSize: 24, fontWeight: '900' }}>{inventory.stockQuantity === null ? 'Not set' : inventory.stockQuantity}</Text>
              <Text style={{ color: '#91a5bd', fontSize: 10 }}>Low-stock threshold: {inventory.lowStockThreshold}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {(['set', 'stock_in', 'stock_out'] as const).map((item) => (
                <Pressable key={item} disabled={inventory.stockQuantity === null && item !== 'set'} onPress={() => setAction(item)} style={{ backgroundColor: action === item ? '#c45a12' : '#263d59', padding: 9, borderRadius: 8, opacity: inventory.stockQuantity === null && item !== 'set' ? 0.4 : 1 }}>
                  <Text style={{ color: '#fff', fontSize: 9, fontWeight: '900' }}>{item === 'set' ? 'Set Opening Stock' : item === 'stock_in' ? 'Stock In' : 'Stock Out'}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={quantity} onChangeText={setQuantity} keyboardType="number-pad" placeholder="Quantity" placeholderTextColor="#8792a5" style={input} />
            <TextInput value={note} onChangeText={setNote} placeholder="Movement note (optional)" placeholderTextColor="#8792a5" style={input} />
            <Pressable disabled={saving || (inventory.stockQuantity === null && action !== 'set')} onPress={() => void save()} style={{ backgroundColor: '#17633e', padding: 10, borderRadius: 9, alignItems: 'center', opacity: saving ? 0.5 : 1 }}>
              <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Stock movement সংরক্ষণ'}</Text>
            </Pressable>
            <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900' }}>Recent Stock Movements</Text>
            {inventory.movements.slice(0, 15).map((movement) => (
              <View key={movement.id} style={{ backgroundColor: '#071426', borderRadius: 9, padding: 9, gap: 3 }}>
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>{movement.action} · {movement.quantity} · {movement.before} → {movement.after}</Text>
                <Text style={{ color: '#91a5bd', fontSize: 9 }}>{movement.note || movement.actorEmail} · {new Date(movement.createdAt).toLocaleString()}</Text>
              </View>
            ))}
            {!inventory.movements.length && <Text style={{ color: '#91a5bd', fontSize: 10 }}>এখনো stock movement নেই।</Text>}
          </>
        )}
      </>}
    </View>
  );
}

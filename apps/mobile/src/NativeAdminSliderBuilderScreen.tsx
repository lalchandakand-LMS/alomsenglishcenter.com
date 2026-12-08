import React, { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { NativeAdminOverview, saveNativeAdminCarousel } from './api';

type HeroSlide = {
  id: string; badgeBn: string; badgeEn: string; titleBn: string; titleEn: string;
  subtitleBn: string; subtitleEn: string; ctaBn: string; ctaEn: string;
  linkUrl?: string; imageUrl: string; mobileImageUrl?: string; targetCategory: string;
  active: boolean; order: number; [key: string]: unknown;
};
type CarouselConfig = { autoplay: boolean; intervalMs: number; animationType: 'fade' | 'slide'; imageFit: 'contain' | 'cover'; showArrows: boolean; showDots: boolean; [key: string]: unknown };
type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onError: (message: string) => void };
const input = { backgroundColor: '#071426', color: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#304861', paddingHorizontal: 9, paddingVertical: 8, fontSize: 11 } as const;

export function NativeAdminSliderBuilderScreen({ token, adminPinToken, overview, onError }: Props) {
  const settings = overview.settings as { heroSliders?: HeroSlide[]; carouselSettings?: CarouselConfig };
  const [slides, setSlides] = useState<HeroSlide[]>(settings.heroSliders || []);
  const [config, setConfig] = useState<CarouselConfig>(settings.carouselSettings || { autoplay: true, intervalMs: 4500, animationType: 'fade', imageFit: 'contain', showArrows: true, showDots: true });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setSlides(settings.heroSliders || []);
    setConfig(settings.carouselSettings || { autoplay: true, intervalMs: 4500, animationType: 'fade', imageFit: 'contain', showArrows: true, showDots: true });
  }, [overview.settings]);

  const patchSlide = (index: number, patch: Partial<HeroSlide>) => setSlides((current) => current.map((slide, i) => i === index ? { ...slide, ...patch } : slide));
  const addSlide = () => setSlides((current) => [...current, {
    id: 'mobile-slide-' + Date.now(), badgeBn: 'নতুন কোর্স', badgeEn: 'NEW COURSE',
    titleBn: 'নতুন স্লাইডের শিরোনাম', titleEn: 'New slide headline',
    subtitleBn: '', subtitleEn: '', ctaBn: 'বিস্তারিত দেখুন', ctaEn: 'Explore',
    linkUrl: '', imageUrl: '', mobileImageUrl: '', targetCategory: 'IELTS',
    active: true, order: current.length + 1,
  }]);
  const save = async () => {
    if (slides.some((slide) => slide.active && (!slide.titleEn.trim() || !slide.imageUrl.trim()))) {
      onError('প্রতিটি active slide-এর English title ও image URL দিতে হবে।'); return;
    }
    if (slides.some((slide) => slide.active && slide.imageUrl && !(slide.imageUrl.startsWith('https://') || (slide.imageUrl.startsWith('/') && !slide.imageUrl.startsWith('//'))))) {
      onError('Slider image URL HTTPS অথবা website-এর /uploads/... path হতে হবে।'); return;
    }
    setSaving(true);
    try {
      await saveNativeAdminCarousel(token, adminPinToken, slides.map((slide, index) => ({ ...slide, order: index + 1 })), config);
      Alert.alert('Slider Builder সংরক্ষিত', 'বিদ্যমান Homepage slider ও transition settings আপডেট হয়েছে।');
    } catch (error) { onError(error instanceof Error ? error.message : 'Slider settings সংরক্ষণ করা যায়নি।'); }
    finally { setSaving(false); }
  };

  return (
    <View style={{ backgroundColor: '#10233b', borderWidth: 1, borderColor: '#29425e', borderRadius: 16, padding: 14, gap: 10 }}>
      <Text style={{ color: '#fff', fontSize: 15, fontWeight: '900' }}>Homepage Slider Builder</Text>
      <Text style={{ color: '#91a5bd', fontSize: 10, lineHeight: 15 }}>বিদ্যমান slider-ই সম্পাদনা হবে; দ্বিতীয় slider system তৈরি হবে না। Slide order তালিকার ক্রম অনুযায়ী সংরক্ষিত হবে।</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Pressable onPress={() => setConfig((current) => ({ ...current, autoplay: !current.autoplay }))} style={{ backgroundColor: config.autoplay ? '#17633e' : '#7f2e35', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Autoplay: {config.autoplay ? 'On' : 'Off'}</Text></Pressable>
        <Pressable onPress={() => setConfig((current) => ({ ...current, showArrows: !current.showArrows }))} style={{ backgroundColor: config.showArrows ? '#17633e' : '#263d59', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Arrows: {config.showArrows ? 'On' : 'Off'}</Text></Pressable>
        <Pressable onPress={() => setConfig((current) => ({ ...current, showDots: !current.showDots }))} style={{ backgroundColor: config.showDots ? '#17633e' : '#263d59', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Dots: {config.showDots ? 'On' : 'Off'}</Text></Pressable>
        <Pressable onPress={() => setConfig((current) => ({ ...current, animationType: current.animationType === 'fade' ? 'slide' : 'fade' }))} style={{ backgroundColor: '#1c5276', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Transition: {config.animationType}</Text></Pressable>
        <Pressable onPress={() => setConfig((current) => ({ ...current, imageFit: current.imageFit === 'contain' ? 'cover' : 'contain' }))} style={{ backgroundColor: '#1c5276', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Image Fit: {config.imageFit}</Text></Pressable>
      </View>
      <TextInput value={String(config.intervalMs)} onChangeText={(value) => setConfig((current) => ({ ...current, intervalMs: Number(value) || 4500 }))} keyboardType="number-pad" placeholder="Autoplay interval in milliseconds" placeholderTextColor="#8792a5" style={input} />
      {slides.map((slide, index) => (
        <View key={slide.id} style={{ backgroundColor: '#071426', borderRadius: 11, padding: 10, gap: 7 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900', flex: 1 }}>Slide {index + 1}</Text>
            <Pressable onPress={() => patchSlide(index, { active: !slide.active })} style={{ backgroundColor: slide.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>{slide.active ? 'Active' : 'Hidden'}</Text></Pressable>
            <Pressable onPress={() => setSlides((current) => current.filter((_, i) => i !== index))} style={{ backgroundColor: '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>Remove</Text></Pressable>
          </View>
          {([
            ['badgeBn', 'Badge (Bangla)'], ['badgeEn', 'Badge (English)'],
            ['titleBn', 'Title (Bangla)'], ['titleEn', 'Title (English)'],
            ['subtitleBn', 'Subtitle (Bangla)'], ['subtitleEn', 'Subtitle (English)'],
            ['ctaBn', 'Button (Bangla)'], ['ctaEn', 'Button (English)'],
            ['imageUrl', 'Desktop image URL'], ['mobileImageUrl', 'Mobile image URL'],
            ['linkUrl', 'Destination URL'], ['targetCategory', 'Target category'],
          ] as const).map(([key, placeholder]) => (
            <TextInput key={key} value={String(slide[key] || '')} onChangeText={(value) => patchSlide(index, { [key]: value })} autoCapitalize="none" placeholder={placeholder} placeholderTextColor="#8792a5" style={input} />
          ))}
        </View>
      ))}
      <Pressable onPress={addSlide} style={{ backgroundColor: '#1c5276', padding: 10, borderRadius: 9, alignItems: 'center' }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>+ Add Slider</Text></Pressable>
      <Pressable disabled={saving} onPress={() => void save()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: saving ? 0.5 : 1 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Slider Builder Save'}</Text></Pressable>
    </View>
  );
}

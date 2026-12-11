import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { API_BASE_URL, NativeAdminOverview, saveNativeAdminCarousel, saveNativeAdminSettings, uploadNativeAdminMedia } from './api';

type HeroSlideElement = { id: string; type: 'heading' | 'text' | 'image' | 'button' | 'shape'; textBn?: string; textEn?: string; imageUrl?: string; linkUrl?: string; x: number; y: number; width: number; height: number; fontSize: number; color: string; backgroundColor: string; visible: boolean; locked: boolean };
type HeroSlide = {
  id: string; badgeBn: string; badgeEn: string; titleBn: string; titleEn: string;
  subtitleBn: string; subtitleEn: string; ctaBn: string; ctaEn: string;
  linkUrl?: string; imageUrl: string; mobileImageUrl?: string; targetCategory: string;
  active: boolean; order: number; elements?: HeroSlideElement[]; overlayOpacity?: number; contentPosition?: 'bottom-left' | 'center' | 'bottom-right'; imagePosition?: 'top' | 'center' | 'bottom'; titleScale?: 'small' | 'medium' | 'large'; titleColor?: string; subtitleColor?: string; badgeBgColor?: string; ctaBgColor?: string; ctaTextColor?: string; [key: string]: unknown;
};
type CarouselConfig = { autoplay: boolean; intervalMs: number; animationType: 'fade' | 'slide'; imageFit: 'contain' | 'cover'; showArrows: boolean; showDots: boolean; transitionDurationMs?: number; sidePreviewsEnabled?: boolean; referenceLayoutVersion?: number; [key: string]: unknown };
type Props = { token: string; adminPinToken: string; overview: NativeAdminOverview; onRefresh: () => Promise<void>; onError: (message: string) => void };
const input = { backgroundColor: '#071426', color: '#fff', borderRadius: 8, borderWidth: 1, borderColor: '#304861', paddingHorizontal: 9, paddingVertical: 8, fontSize: 11 } as const;

export function NativeAdminSliderBuilderScreen({ token, adminPinToken, overview, onRefresh, onError }: Props) {
  const settings = overview.settings as { heroSliders?: HeroSlide[]; carouselSettings?: CarouselConfig };
  const [slides, setSlides] = useState<HeroSlide[]>(settings.heroSliders || []);
  const [config, setConfig] = useState<CarouselConfig>(settings.carouselSettings || { autoplay: true, intervalMs: 4500, animationType: 'fade', imageFit: 'contain', showArrows: true, showDots: true, transitionDurationMs: 900, sidePreviewsEnabled: true, referenceLayoutVersion: 2 });
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  useEffect(() => {
    setSlides(settings.heroSliders || []);
    setConfig(settings.carouselSettings || { autoplay: true, intervalMs: 4500, animationType: 'fade', imageFit: 'contain', showArrows: true, showDots: true, transitionDurationMs: 900, sidePreviewsEnabled: true, referenceLayoutVersion: 2 });
  }, [overview.settings]);

  const mediaLibrary = ((overview.settings as { mediaLibrary?: Array<{ id: string; name: string; url: string }> }).mediaLibrary || []).filter((asset) => asset.url);
  const mediaChoices = (currentUrl: string, apply: (url: string) => void, disabled = false) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {mediaLibrary.slice(0, 12).map((asset) => (
        <Pressable key={asset.id} disabled={disabled} onPress={() => apply(asset.url)} style={{ backgroundColor: currentUrl === asset.url ? '#ffedd5' : '#263d59', padding: 6, borderRadius: 6, opacity: disabled ? 0.45 : 1 }}>
          <Text style={{ color: currentUrl === asset.url ? '#7c2d12' : '#fff', fontSize: 8 }}>Media: {asset.name || asset.url}</Text>
        </Pressable>
      ))}
    </View>
  );

  const patchSlide = (index: number, patch: Partial<HeroSlide>) => setSlides((current) => current.map((slide, i) => i === index ? { ...slide, ...patch } : slide));
  const uploadSlideImage = async (apply: (url: string) => void) => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { onError('ছবি আপলোড করতে Gallery permission দিতে হবে।'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: false, quality: 0.85, base64: true });
      if (result.canceled || !result.assets[0]) return;
      const selected = result.assets[0];
      if (!selected.base64) { onError('নির্বাচিত ছবির data পড়া যায়নি। আবার চেষ্টা করুন।'); return; }
      const mime = (selected.mimeType || 'image/jpeg').toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(mime)) { onError('শুধু PNG, JPG অথবা WebP ছবি আপলোড করা যাবে।'); return; }
      const estimatedBytes = Math.floor(selected.base64.length * 3 / 4);
      if (estimatedBytes < 1 || estimatedBytes > 5 * 1024 * 1024) { onError('ছবির সাইজ ৫ MB-এর মধ্যে হতে হবে।'); return; }
      setUploadingImage(true);
      const uploaded = await uploadNativeAdminMedia(token, adminPinToken, 'data:' + mime + ';base64,' + selected.base64, selected.fileName || 'aec-slider-image', 'hero-sliders');
      const currentMedia = ((overview.settings as { mediaLibrary?: Array<{ id: string; name: string; url: string; folder: string; addedAtIso: string }> }).mediaLibrary || []);
      const nextMedia = [uploaded.asset, ...currentMedia.filter((asset) => asset.id !== uploaded.asset.id)].slice(0, 80);
      await saveNativeAdminSettings(token, adminPinToken, { mediaLibrary: nextMedia });
      apply(uploaded.url);
      await onRefresh();
      Alert.alert('ছবি আপলোড হয়েছে', 'ছবিটি Website Media Library-তে সংরক্ষণ হয়েছে এবং Slider field-এ বসানো হয়েছে।');
    } catch (error) { onError(error instanceof Error ? error.message : 'Slider image আপলোড করা যায়নি।'); }
    finally { setUploadingImage(false); }
  };
  const addSlide = () => setSlides((current) => [...current, {
    id: 'mobile-slide-' + Date.now(), badgeBn: 'নতুন কোর্স', badgeEn: 'NEW COURSE',
    titleBn: 'নতুন স্লাইডের শিরোনাম', titleEn: 'New slide headline',
    subtitleBn: '', subtitleEn: '', ctaBn: 'বিস্তারিত দেখুন', ctaEn: 'Explore',
    linkUrl: '', imageUrl: '', mobileImageUrl: '', targetCategory: 'IELTS',
    active: true, order: current.length + 1,
  }]);
  const addLayer = (slideIndex: number, type: HeroSlideElement['type']) => {
    const count = slides[slideIndex].elements?.length || 0;
    const layer: HeroSlideElement = { id: 'mobile-layer-' + Date.now() + '-' + type, type, textBn: type === 'heading' ? 'নতুন শিরোনাম' : type === 'button' ? 'এখনই দেখুন' : 'নতুন লেখা', textEn: type === 'heading' ? 'New Heading' : type === 'button' ? 'Explore Now' : 'New text', imageUrl: '', linkUrl: '', x: 8, y: Math.min(75, 12 + count * 12), width: type === 'shape' ? 18 : 55, height: type === 'image' || type === 'shape' ? 18 : 12, fontSize: type === 'heading' ? 28 : 16, color: '#FFFFFF', backgroundColor: type === 'button' || type === 'shape' ? '#EA580C' : 'transparent', visible: true, locked: false };
    patchSlide(slideIndex, { elements: [...(slides[slideIndex].elements || []), layer] });
  };
  const patchLayer = (slideIndex: number, layerId: string, patch: Partial<HeroSlideElement>) => patchSlide(slideIndex, { elements: (slides[slideIndex].elements || []).map((layer) => layer.id === layerId ? { ...layer, ...patch } : layer) });
  const moveLayer = (slideIndex: number, layerIndex: number, direction: -1 | 1) => {
    const layers = [...(slides[slideIndex].elements || [])];
    const target = layerIndex + direction;
    if (target < 0 || target >= layers.length) return;
    [layers[layerIndex], layers[target]] = [layers[target], layers[layerIndex]];
    patchSlide(slideIndex, { elements: layers });
  };
  const duplicateSlide = (index: number) => {
    const original = slides[index];
    const duplicate: HeroSlide = { ...original, id: 'mobile-slide-copy-' + Date.now(), elements: (original.elements || []).map((layer) => ({ ...layer, id: 'mobile-layer-copy-' + Date.now() + '-' + layer.id })) };
    setSlides((current) => [...current.slice(0, index + 1), duplicate, ...current.slice(index + 1)]);
  };
  const save = async () => {
    if (slides.some((slide) => slide.active && (!slide.titleEn.trim() || !slide.imageUrl.trim()))) {
      onError('প্রতিটি active slide-এর English title ও image URL দিতে হবে।'); return;
    }
    if (slides.some((slide) => slide.active && slide.imageUrl && !(slide.imageUrl.startsWith('https://') || (slide.imageUrl.startsWith('/') && !slide.imageUrl.startsWith('//'))))) {
      onError('Slider image URL HTTPS অথবা website-এর /uploads/... path হতে হবে।'); return;
    }
    if (slides.some((slide) => (slide.overlayOpacity !== undefined && (slide.overlayOpacity < 15 || slide.overlayOpacity > 90)) || (slide.titleColor && !/^#[0-9a-fA-F]{6}$/.test(slide.titleColor)) || (slide.subtitleColor && !/^#[0-9a-fA-F]{6}$/.test(slide.subtitleColor)) || (slide.badgeBgColor && !/^#[0-9a-fA-F]{6}$/.test(slide.badgeBgColor)) || (slide.ctaBgColor && !/^#[0-9a-fA-F]{6}$/.test(slide.ctaBgColor)) || (slide.ctaTextColor && !/^#[0-9a-fA-F]{6}$/.test(slide.ctaTextColor)))) {
      onError('Slide design color ও overlay মান সঠিক format-এ দিন।'); return;
    }
    if (slides.some((slide) => (slide.elements || []).some((layer) => layer.x < 0 || layer.x > 100 || layer.y < 0 || layer.y > 100 || layer.width < 1 || layer.width > 100 || layer.height < 1 || layer.height > 100 || layer.fontSize < 8 || layer.fontSize > 96 || !/^#[0-9a-fA-F]{6}$/.test(layer.color) || !(layer.backgroundColor === 'transparent' || /^#[0-9a-fA-F]{6}$/.test(layer.backgroundColor))))) {
      onError('Slider layer-এর position, size, font ও color সঠিক format-এ দিন।'); return;
    }
    if (slides.some((slide) => (slide.elements || []).some((layer) => layer.type === 'image' && layer.visible && !layer.imageUrl?.trim()))) {
      onError('প্রতিটি visible Image layer-এর image URL দিতে হবে।'); return;
    }
    if (slides.some((slide) => (slide.elements || []).some((layer) => layer.type === 'image' && layer.visible && layer.imageUrl && !(layer.imageUrl.startsWith('https://') || (layer.imageUrl.startsWith('/') && !layer.imageUrl.startsWith('//')))))) {
      onError('Layer image URL HTTPS অথবা website-এর /uploads/... path হতে হবে।'); return;
    }
    setSaving(true);
    try {
      await saveNativeAdminCarousel(token, adminPinToken, slides.map((slide, index) => ({ ...slide, order: index + 1 })), config);
      Alert.alert('Slider Builder সংরক্ষিত', 'বিদ্যমান Homepage slider ও transition settings আপডেট হয়েছে।');
      try {
        await onRefresh();
      } catch {
        onError('Slider সংরক্ষিত হয়েছে, তবে সর্বশেষ server data refresh করা যায়নি।');
      }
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
        <Pressable onPress={() => setConfig((current) => ({ ...current, sidePreviewsEnabled: current.sidePreviewsEnabled === false }))} style={{ backgroundColor: config.sidePreviewsEnabled === false ? '#263d59' : '#17633e', padding: 8, borderRadius: 8 }}><Text style={{ color: '#fff', fontSize: 9 }}>Side Previews: {config.sidePreviewsEnabled === false ? 'Off' : 'On'}</Text></Pressable>
      </View>
      <TextInput value={String(config.intervalMs)} onChangeText={(value) => setConfig((current) => ({ ...current, intervalMs: Number(value) || 4500 }))} keyboardType="number-pad" placeholder="Autoplay interval in milliseconds" placeholderTextColor="#8792a5" style={input} />
      <TextInput value={String(config.transitionDurationMs ?? 900)} onChangeText={(value) => setConfig((current) => ({ ...current, transitionDurationMs: Number(value) || 900, referenceLayoutVersion: 2 }))} keyboardType="number-pad" placeholder="Transition duration (550–1600 ms)" placeholderTextColor="#8792a5" style={input} />
      {slides.map((slide, index) => (
        <View key={slide.id} style={{ backgroundColor: '#071426', borderRadius: 11, padding: 10, gap: 7 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ color: '#ffb36f', fontSize: 11, fontWeight: '900', flex: 1 }}>Slide {index + 1}</Text>
            <Pressable disabled={index === 0} onPress={() => setSlides((current) => { const next = [...current]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; })} style={{ backgroundColor: '#263d59', padding: 7, borderRadius: 7, opacity: index === 0 ? 0.35 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>↑</Text></Pressable>
            <Pressable disabled={index === slides.length - 1} onPress={() => setSlides((current) => { const next = [...current]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; })} style={{ backgroundColor: '#263d59', padding: 7, borderRadius: 7, opacity: index === slides.length - 1 ? 0.35 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>↓</Text></Pressable>
            <Pressable onPress={() => patchSlide(index, { active: !slide.active })} style={{ backgroundColor: slide.active ? '#17633e' : '#7f2e35', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>{slide.active ? 'Active' : 'Hidden'}</Text></Pressable>
            <Pressable onPress={() => duplicateSlide(index)} style={{ backgroundColor: '#1c5276', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>Copy</Text></Pressable>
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
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable disabled={uploadingImage} onPress={() => void uploadSlideImage((url) => patchSlide(index, { imageUrl: url }))} style={{ backgroundColor: '#1c5276', padding: 8, borderRadius: 7, opacity: uploadingImage ? 0.5 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>{uploadingImage ? 'Uploading…' : 'Gallery → Desktop Image'}</Text></Pressable>
            <Pressable disabled={uploadingImage} onPress={() => void uploadSlideImage((url) => patchSlide(index, { mobileImageUrl: url }))} style={{ backgroundColor: '#1c5276', padding: 8, borderRadius: 7, opacity: uploadingImage ? 0.5 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>Gallery → Mobile Image</Text></Pressable>
          </View>
          {mediaChoices(slide.imageUrl, (url) => patchSlide(index, { imageUrl: url }))}
          {mediaChoices(slide.mobileImageUrl || '', (url) => patchSlide(index, { mobileImageUrl: url }))}
          <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '900' }}>Slide Layer Builder</Text>
          <View style={{ height: 176, borderRadius: 9, overflow: 'hidden', backgroundColor: '#0b1728', borderWidth: 1, borderColor: '#304861' }}>
            {!!slide.imageUrl && <Image source={{ uri: slide.imageUrl.startsWith('/') ? API_BASE_URL + slide.imageUrl : slide.imageUrl }} resizeMode={config.imageFit === 'cover' ? 'cover' : 'contain'} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' }} />}
            <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,' + ((slide.overlayOpacity ?? 58) / 100) + ')' }} />
            {(slide.elements || []).length === 0 && <View style={{ position: 'absolute', left: 8, right: 8, bottom: 8, alignItems: slide.contentPosition === 'center' ? 'center' : slide.contentPosition === 'bottom-right' ? 'flex-end' : 'flex-start' }}>
              {!!(slide.badgeEn || slide.badgeBn) && <Text style={{ color: '#fff', backgroundColor: slide.badgeBgColor || '#EA580C', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8, fontSize: 8 }}>{slide.badgeEn || slide.badgeBn}</Text>}
              <Text numberOfLines={2} style={{ color: slide.titleColor || '#FFFFFF', fontWeight: '900', fontSize: slide.titleScale === 'large' ? 18 : slide.titleScale === 'small' ? 11 : 14, textAlign: slide.contentPosition === 'center' ? 'center' : slide.contentPosition === 'bottom-right' ? 'right' : 'left' }}>{slide.titleEn || slide.titleBn}</Text>
              <Text numberOfLines={2} style={{ color: slide.subtitleColor || '#E2E8F0', fontSize: 9, textAlign: slide.contentPosition === 'center' ? 'center' : slide.contentPosition === 'bottom-right' ? 'right' : 'left' }}>{slide.subtitleEn || slide.subtitleBn}</Text>
              <Text style={{ color: slide.ctaTextColor || '#FFFFFF', backgroundColor: slide.ctaBgColor || '#EA580C', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, fontSize: 8 }}>{slide.ctaEn || slide.ctaBn}</Text>
            </View>}
            {(slide.elements || []).filter((layer) => layer.visible).map((layer) => <View key={layer.id} style={{ position: 'absolute', left: `${layer.x}%` as `${number}%`, top: `${layer.y}%` as `${number}%`, width: `${layer.width}%` as `${number}%`, height: `${layer.height}%` as `${number}%`, alignItems: 'center', justifyContent: 'center', backgroundColor: layer.backgroundColor, borderRadius: layer.type === 'button' || layer.type === 'shape' ? 8 : 0, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff55' }}>
              {layer.type === 'image' && layer.imageUrl ? <Image source={{ uri: layer.imageUrl.startsWith('/') ? API_BASE_URL + layer.imageUrl : layer.imageUrl }} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> : <Text numberOfLines={2} style={{ color: layer.color, fontSize: Math.max(8, Math.min(18, layer.fontSize * 0.55)), fontWeight: layer.type === 'heading' ? '900' : '700', textAlign: 'center' }}>{layer.textEn || layer.textBn}</Text>}
            </View>)}
            {!slide.imageUrl && <Text style={{ color: '#91a5bd', textAlign: 'center', marginTop: 72, fontSize: 10 }}>Slide preview · add a background image URL</Text>}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{(['heading', 'text', 'image', 'button', 'shape'] as const).map((type) => <Pressable key={type} onPress={() => addLayer(index, type)} style={{ backgroundColor: '#1c5276', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>+ {type}</Text></Pressable>)}</View>
          <Text style={{ color: '#ffb36f', fontSize: 10, fontWeight: '900' }}>Slide Design Studio</Text>
          <TextInput value={String(slide.overlayOpacity ?? 58)} onChangeText={(value) => patchSlide(index, { overlayOpacity: Math.min(90, Math.max(15, Number(value) || 58)) })} keyboardType="number-pad" placeholder="Dark overlay opacity (15–90%)" placeholderTextColor="#8792a5" style={input} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
            {(['bottom-left', 'center', 'bottom-right'] as const).map((position) => <Pressable key={position} onPress={() => patchSlide(index, { contentPosition: position })} style={{ backgroundColor: (slide.contentPosition || 'bottom-left') === position ? '#c45a12' : '#263d59', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>{position}</Text></Pressable>)}
            {(['top', 'center', 'bottom'] as const).map((position) => <Pressable key={position} onPress={() => patchSlide(index, { imagePosition: position })} style={{ backgroundColor: (slide.imagePosition || 'center') === position ? '#c45a12' : '#263d59', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>Image {position}</Text></Pressable>)}
            {(['small', 'medium', 'large'] as const).map((scale) => <Pressable key={scale} onPress={() => patchSlide(index, { titleScale: scale })} style={{ backgroundColor: (slide.titleScale || 'medium') === scale ? '#c45a12' : '#263d59', padding: 7, borderRadius: 7 }}><Text style={{ color: '#fff', fontSize: 9 }}>Title {scale}</Text></Pressable>)}
          </View>
          {([['titleColor', 'Heading color'], ['subtitleColor', 'Description color'], ['badgeBgColor', 'Badge background'], ['ctaBgColor', 'Button background'], ['ctaTextColor', 'Button text color']] as const).map(([key, label]) => <TextInput key={key} value={String(slide[key] || '')} onChangeText={(value) => patchSlide(index, { [key]: value })} placeholder={label + ' (#RRGGBB)'} placeholderTextColor="#8792a5" style={input} />)}
          {(slide.elements || []).map((layer, layerIndex) => <View key={layer.id} style={{ backgroundColor: '#10233b', borderRadius: 8, padding: 8, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Text style={{ color: '#fff', fontSize: 9, fontWeight: '900', flex: 1 }}>{layer.type.toUpperCase()} · {layerIndex + 1}</Text>
              <Pressable disabled={layerIndex === 0 || layer.locked} onPress={() => moveLayer(index, layerIndex, -1)} style={{ backgroundColor: '#263d59', padding: 6, borderRadius: 6, opacity: layerIndex === 0 || layer.locked ? 0.35 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>↑</Text></Pressable>
              <Pressable disabled={layerIndex === (slide.elements || []).length - 1 || layer.locked} onPress={() => moveLayer(index, layerIndex, 1)} style={{ backgroundColor: '#263d59', padding: 6, borderRadius: 6, opacity: layerIndex === (slide.elements || []).length - 1 || layer.locked ? 0.35 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>↓</Text></Pressable>
              <Pressable onPress={() => patchLayer(index, layer.id, { visible: !layer.visible })} style={{ backgroundColor: layer.visible ? '#17633e' : '#7f2e35', padding: 6, borderRadius: 6 }}><Text style={{ color: '#fff', fontSize: 9 }}>{layer.visible ? 'Show' : 'Hidden'}</Text></Pressable>
              <Pressable onPress={() => patchLayer(index, layer.id, { locked: !layer.locked })} style={{ backgroundColor: '#263d59', padding: 6, borderRadius: 6 }}><Text style={{ color: '#fff', fontSize: 9 }}>{layer.locked ? 'Unlock' : 'Lock'}</Text></Pressable>
              <Pressable onPress={() => patchSlide(index, { elements: (slide.elements || []).filter((item) => item.id !== layer.id) })} style={{ backgroundColor: '#7f2e35', padding: 6, borderRadius: 6 }}><Text style={{ color: '#fff', fontSize: 9 }}>Delete</Text></Pressable>
            </View>
            <TextInput editable={!layer.locked} value={layer.textEn || ''} onChangeText={(value) => patchLayer(index, layer.id, { textEn: value })} placeholder="Layer text (English)" placeholderTextColor="#8792a5" style={[input, { opacity: layer.locked ? 0.5 : 1 }]} />
            <TextInput editable={!layer.locked} value={layer.textBn || ''} onChangeText={(value) => patchLayer(index, layer.id, { textBn: value })} placeholder="Layer text (Bangla)" placeholderTextColor="#8792a5" style={[input, { opacity: layer.locked ? 0.5 : 1 }]} />
            {layer.type === 'image' && <TextInput editable={!layer.locked} value={layer.imageUrl || ''} onChangeText={(value) => patchLayer(index, layer.id, { imageUrl: value })} autoCapitalize="none" placeholder="Layer image URL" placeholderTextColor="#8792a5" style={input} />}
             {layer.type === 'image' && <Pressable disabled={uploadingImage || layer.locked} onPress={() => void uploadSlideImage((url) => patchLayer(index, layer.id, { imageUrl: url }))} style={{ backgroundColor: '#1c5276', padding: 8, borderRadius: 7, opacity: uploadingImage || layer.locked ? 0.5 : 1 }}><Text style={{ color: '#fff', fontSize: 9 }}>Gallery → Layer Image</Text></Pressable>}
            {layer.type === 'image' && mediaChoices(layer.imageUrl || '', (url) => patchLayer(index, layer.id, { imageUrl: url }), layer.locked)}
            {layer.type === 'button' && <TextInput editable={!layer.locked} value={layer.linkUrl || ''} onChangeText={(value) => patchLayer(index, layer.id, { linkUrl: value })} autoCapitalize="none" placeholder="Button destination URL" placeholderTextColor="#8792a5" style={input} />}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>{(['x', 'y', 'width', 'height', 'fontSize'] as const).map((key) => <View key={key} style={{ width: '31%', gap: 3 }}><Text style={{ color: '#91a5bd', fontSize: 8 }}>{key.toUpperCase()}</Text><TextInput editable={!layer.locked} value={String(layer[key])} onChangeText={(value) => patchLayer(index, layer.id, { [key]: Number(value) || 0 })} keyboardType="decimal-pad" style={input} /></View>)}</View>
            <TextInput editable={!layer.locked} value={layer.color} onChangeText={(value) => patchLayer(index, layer.id, { color: value })} placeholder="Text color #RRGGBB" placeholderTextColor="#8792a5" style={input} />
            <TextInput editable={!layer.locked} value={layer.backgroundColor} onChangeText={(value) => patchLayer(index, layer.id, { backgroundColor: value })} placeholder="Fill color #RRGGBB or transparent" placeholderTextColor="#8792a5" style={input} />
          </View>)}
        </View>
      ))}
      <Pressable onPress={addSlide} style={{ backgroundColor: '#1c5276', padding: 10, borderRadius: 9, alignItems: 'center' }}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>+ Add Slider</Text></Pressable>
      <Pressable disabled={saving} onPress={() => void save()} style={{ backgroundColor: '#c45a12', padding: 11, borderRadius: 9, alignItems: 'center', opacity: saving ? 0.5 : 1 }}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '900' }}>{saving ? 'সংরক্ষণ হচ্ছে…' : 'Slider Builder Save'}</Text></Pressable>
    </View>
  );
}

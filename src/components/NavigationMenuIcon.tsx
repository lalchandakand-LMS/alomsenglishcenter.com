import {
  Award, BadgeCheck, BookMarked, BookOpen, BriefcaseBusiness, CalendarDays,
  ClipboardList, FileText, Gift, Globe, GraduationCap, Headphones, Home,
  Images, Languages, Laptop, Library, Mail, MapPin, Mic, MonitorPlay,
  Newspaper, PenLine, Phone, ShieldCheck, ShoppingBag, Sparkles, UserRound,
  Users, Video, type LucideIcon,
} from 'lucide-react';

export const NAVIGATION_ICON_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'book-open', label: 'Book Open' },
  { value: 'graduation-cap', label: 'Graduation Cap' },
  { value: 'laptop', label: 'Laptop' },
  { value: 'award', label: 'Award' },
  { value: 'gift', label: 'Gift' },
  { value: 'users', label: 'Users' },
  { value: 'video', label: 'Video' },
  { value: 'badge-check', label: 'Verified Badge' },
  { value: 'images', label: 'Gallery' },
  { value: 'home', label: 'Home' },
  { value: 'file-text', label: 'Document' },
  { value: 'shopping-bag', label: 'Shopping Bag' },
  { value: 'calendar-days', label: 'Calendar' },
  { value: 'headphones', label: 'Headphones' },
  { value: 'mic', label: 'Microphone' },
  { value: 'briefcase-business', label: 'Business' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'newspaper', label: 'News' },
  { value: 'user-round', label: 'User' },
  { value: 'globe', label: 'Globe' },
  { value: 'phone', label: 'Phone' },
  { value: 'mail', label: 'Mail' },
  { value: 'map-pin', label: 'Map Pin' },
  { value: 'clipboard-list', label: 'Checklist' },
  { value: 'book-marked', label: 'Bookmarked' },
  { value: 'languages', label: 'Languages' },
  { value: 'pen-line', label: 'Writing' },
  { value: 'library', label: 'Library' },
  { value: 'monitor-play', label: 'Online Learning' },
  { value: 'shield-check', label: 'Security' },
];

const ICONS: Record<string, LucideIcon> = {
  award: Award, 'badge-check': BadgeCheck, 'book-marked': BookMarked,
  'book-open': BookOpen, 'briefcase-business': BriefcaseBusiness,
  'calendar-days': CalendarDays, 'clipboard-list': ClipboardList,
  'file-text': FileText, gift: Gift, globe: Globe,
  'graduation-cap': GraduationCap, headphones: Headphones, home: Home,
  images: Images, languages: Languages, laptop: Laptop, library: Library,
  mail: Mail, 'map-pin': MapPin, mic: Mic, 'monitor-play': MonitorPlay,
  newspaper: Newspaper, 'pen-line': PenLine, phone: Phone,
  'shield-check': ShieldCheck, 'shopping-bag': ShoppingBag,
  sparkles: Sparkles, 'user-round': UserRound, users: Users, video: Video,
};

export function NavigationMenuIcon({ icon, className = 'h-4 w-4' }: { icon?: string; className?: string }) {
  const Icon = ICONS[icon || ''] || FileText;
  return <Icon aria-hidden="true" className={className} data-navigation-icon={ICONS[icon || ''] ? icon : 'file-text'} />;
}

// Central icon system — Lucide (consistent 1.75px stroke, 24px grid).
// Replaces emoji in ALL interface chrome: navigation, module icons, action
// buttons, status indicators, dashboard decoration.
// Emoji may still appear inside user records or assistant prose — that is
// content, not interface design.
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  BellRing,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  Droplets,
  Eye,
  FileText,
  Filter,
  Flame,
  FlaskConical,
  Flower2,
  Gauge,
  Heart,
  HelpCircle,
  Home,
  Info,
  Layers,
  LayoutGrid,
  Lightbulb,
  ListChecks,
  Lock,
  Menu,
  MessageCircle,
  MessageSquare,
  Minus,
  Moon,
  PanelLeft,
  PanelLeftClose,
  Pause,
  Pencil,
  PieChart,
  Play,
  Plus,
  Radar,
  Repeat,
  RotateCcw,
  Search,
  Scissors,
  Send,
  Settings,
  Shield,
  Sparkles,
  Sprout,
  Square,
  Sun,
  Target,
  ThumbsDown,
  ThumbsUp,
  Timer,
  Trash2,
  TrendingUp,
  Upload,
  User,
  VolumeX,
  Wand2,
  Wind,
  X,
  Zap,
} from 'lucide-react'

export {
  Activity, AlertCircle, AlertTriangle, ArrowRight, Bell, BellRing, BookMarked, BookOpen,
  CalendarDays, Check, CheckCircle2, CheckSquare, ChevronDown, ChevronLeft, ChevronRight,
  ClipboardList, Clock, Download, Droplets, Eye, FileText, Filter, FlaskConical, Flame, Flower2,
  Gauge, Heart, HelpCircle, Home, Info, Layers, LayoutGrid, Lightbulb, ListChecks, Lock,
  Menu, MessageCircle, MessageSquare, Minus, Moon, PanelLeft, PanelLeftClose, Pause, Pencil,
  PieChart, Play, Plus, Radar, Repeat, RotateCcw, Scissors, Search, Send, Settings, Shield,
  Sparkles, Sprout, Square, Sun, Target, ThumbsDown, ThumbsUp, Timer, Trash2, TrendingUp, Upload, User,
  VolumeX, Wand2, Wind, X, Zap,
}

// Semantic status icons used across the app.
export const STATUS_ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
  info: Info,
  pending: Clock,
  locked: Lock,
}

// Module → icon (used by navigation, shortcuts, calendar filters, AI context).
export const MODULE_ICONS = {
  home: Home,
  assistant: Sparkles,
  planner: ClipboardList,
  calendar: CalendarDays,
  hair: Droplets,
  skincare: Flower2,
  study: BookOpen,
  habits: Repeat,
  goals: Target,
  insights: TrendingUp,
  products: FlaskConical,
  routines: Layers,
  journal: FileText,
  settings: Settings,
}

// Category → restrained color token (calendar + insights). Ink variants so
// icons built on them clear WCAG AA contrast on both themes.
export const MODULE_TONES = {
  hair: 'var(--sky-ink)',
  skincare: 'var(--rose-ink)',
  study: 'var(--accent-strong)',
  habits: 'var(--sage-ink)',
  goals: 'var(--gold-ink)',
  calendar: 'var(--accent-strong)',
  products: 'var(--sky-ink)',
  routines: 'var(--rose-ink)',
  journal: 'var(--sage-ink)',
  settings: 'var(--muted)',
}

/** Small helper: render an icon with app-default sizing. */
export function Icon({ icon: I, size = 18, strokeWidth = 1.75, className = '', ...rest }) {
  if (!I) return null
  return <I size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" {...rest} />
}

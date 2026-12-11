import React from "react";
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BadgeExclamationPoint,
  Banknote,
  Bell,
  BuildingComplex,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Camera,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleCheckBig,
  CircleExclamationPoint,
  CirclePlus,
  CircleUser,
  CircleX,
  Clock,
  CloudUpload,
  Coins,
  Copy,
  CreditCard,
  Download,
  EllipsisVertical,
  Eye,
  EyeOff,
  FileClock,
  FilePen,
  FilePlus,
  FileText,
  FileUp,
  Flag,
  Funnel,
  House,
  IdCard,
  Image as ImageIcon,
  ImagePlus,
  Info,
  Key,
  Landmark,
  LayoutGrid,
  LoaderCircle,
  Lock,
  LockOpen,
  LogOut,
  Mail,
  MapPin,
  Medal,
  Megaphone,
  Menu,
  MessageCircleMore,
  MessageSquare,
  MessagesSquare,
  Minus,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Receipt,
  ReceiptText,
  RefreshCcw,
  RefreshCw,
  Save,
  ScanLine,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SquareArrowOutUpRight,
  SquarePen,
  Trash,
  TriangleExclamationPoint,
  Upload,
  User,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  WifiOff,
  X,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";

/**
 * Satu-satunya pintu masuk ikon di aplikasi. Semua halaman memanggil
 * `<Icon name="…" />`, bukan paket ikon langsung, supaya set ikon bisa
 * diganti sekali jalan. Nama di sini semantik; padanan Material Symbols dari
 * desain Stitch dicatat di komentar.
 */

/** Logo WhatsApp: set garis (Lucide) tidak memuat ikon merek. */
export const WhatsApp = React.forwardRef<SVGSVGElement, React.SVGProps<SVGSVGElement> & { size?: number | string; strokeWidth?: number | string; absoluteStrokeWidth?: boolean }>(
  ({ size = 24, strokeWidth: _sw, absoluteStrokeWidth: _asw, ...props }, ref) => (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      {...props}
    >
      <path d="M12.04 2a9.9 9.9 0 0 0-8.53 14.94L2 22l5.2-1.47A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.09.87.88-3-.2-.31a8.2 8.2 0 1 1 6.89 3.77Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.56.12-.16.25-.64.8-.78.97-.15.16-.29.18-.54.06-.25-.12-1.04-.38-1.98-1.22a7.4 7.4 0 0 1-1.37-1.7c-.14-.25 0-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.41-.56-.42h-.47a.9.9 0 0 0-.66.31c-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.6.19 1.14.16 1.56.1.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.17-.06-.1-.22-.17-.47-.29Z" />
    </svg>
  )
);
WhatsApp.displayName = "WhatsApp";

const ICONS = {
  // Dokumen & surat
  document: FileText, // description
  "document-add": FilePlus, // note_add
  "document-edit": FilePen, // edit_note
  "document-pending": FileClock, // pending_actions
  "document-upload": FileUp, // upload_file
  "edit-document": SquarePen, // edit_document
  receipt: Receipt, // receipt
  "receipt-long": ReceiptText, // receipt_long
  print: Printer, // print
  "qr-code": QrCode, // qr_code_2
  "qr-scan": ScanLine, // qr_code_scanner

  // Keuangan
  wallet: Wallet, // account_balance_wallet
  bank: Landmark, // account_balance
  payments: Banknote, // payments
  coins: Coins,
  "credit-card": CreditCard,
  chart: ChartColumn, // bar_chart
  income: ArrowDownLeft,
  expense: ArrowUpRight,

  // Navigasi
  home: House, // home
  dashboard: LayoutGrid,
  menu: Menu, // menu
  "chevron-right": ChevronRight, // chevron_right
  "chevron-left": ChevronLeft, // chevron_left
  "chevron-down": ChevronDown, // expand_more
  "arrow-right": ArrowRight, // arrow_forward
  "arrow-left": ArrowLeft, // arrow_back
  "arrow-up": ArrowUp, // arrow_upward
  "arrow-down": ArrowDown, // arrow_downward
  "external-link": SquareArrowOutUpRight,
  logout: LogOut, // logout
  settings: Settings, // settings
  more: EllipsisVertical, // more_vert

  // Orang & akses
  user: User, // person
  "user-circle": CircleUser,
  "user-add": UserPlus, // person_add
  "user-verified": UserCheck, // shield_person
  "user-admin": UserCog, // admin_panel_settings
  users: Users, // group, groups
  "id-card": IdCard,
  "shield-check": ShieldCheck, // verified_user
  "shield-alert": ShieldAlert,
  lock: Lock, // lock
  unlock: LockOpen,
  key: Key,
  building: BuildingComplex, // apartment

  // Komunikasi
  notification: Bell, // notifications
  announcement: Megaphone, // campaign
  chat: MessageSquare, // chat
  forum: MessagesSquare, // forum
  "chat-dots": MessageCircleMore,
  mail: Mail,
  send: Send, // send
  share: Share2,
  whatsapp: WhatsApp,

  // Waktu & tempat
  calendar: Calendar, // calendar_today
  event: CalendarDays, // event
  "event-note": CalendarCheck, // event_note
  clock: Clock, // schedule
  location: MapPin, // location_on

  // Aksi
  search: Search, // search
  zoom: ZoomIn,
  filter: Funnel,
  refresh: RefreshCw, // refresh
  sync: RefreshCcw, // sync
  close: X, // close
  add: Plus, // add
  "add-circle": CirclePlus, // add_circle
  remove: Minus, // remove
  edit: Pencil, // edit
  delete: Trash, // delete
  copy: Copy, // content_copy
  download: Download, // download
  upload: Upload,
  "cloud-upload": CloudUpload, // cloud_upload
  save: Save, // save
  camera: Camera, // photo_camera
  "image-add": ImagePlus, // add_a_photo
  image: ImageIcon,
  visibility: Eye, // visibility
  "visibility-off": EyeOff, // visibility_off
  check: Check, // check
  spinner: LoaderCircle,

  // Status
  "check-circle": CircleCheck, // check_circle
  "task-done": CircleCheckBig, // task_alt
  info: Info, // info
  warning: TriangleExclamationPoint, // warning
  report: Flag, // report_problem
  "priority-high": BadgeExclamationPoint, // priority_high
  error: CircleExclamationPoint, // error
  "error-circle": CircleX,
  offline: WifiOff,
  medal: Medal,
} satisfies Record<string, LucideIcon | typeof WhatsApp>;

export type IconName = keyof typeof ICONS;

export interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, "ref"> {
  name: IconName;
  /** Ukuran sisi dalam px. Default 20. */
  size?: number;
  /** Tebal garis. Default 2 sesuai grid 24px Lucide. */
  strokeWidth?: number;
  /**
   * Label untuk pembaca layar. Tanpa label, ikon dianggap dekoratif dan
   * disembunyikan (`aria-hidden`). Tombol khusus ikon tetap butuh
   * `aria-label` di tombolnya.
   */
  label?: string;
}

export function Icon({ name, size = 20, strokeWidth = 2, label, className, ...rest }: IconProps) {
  const Component = ICONS[name];
  const a11y = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const, focusable: "false" as const };
  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      {...a11y}
      {...rest}
    />
  );
}

export default Icon;

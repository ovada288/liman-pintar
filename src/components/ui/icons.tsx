/**
 * Nama ikon lama (Phosphor) dipetakan ke Lucide, supaya tiap halaman cukup
 * mengganti baris import. Prop `weight` Phosphor diterjemahkan ke tebal garis.
 * Ikon baru sebaiknya memakai <Icon name="..."> dari ./Icon.
 */
import React from "react";
import * as L from "lucide-react";
import { WhatsApp } from "./Icon";

type Weight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";
export type IconProps = Omit<React.SVGProps<SVGSVGElement>, "ref"> & { size?: number | string; weight?: Weight };
export type Icon = React.FC<IconProps>;

function wrap(C: React.ElementType, name: string): Icon {
  const W: Icon = ({ weight, size = 20, className, ...rest }) => (
    <C
      size={size}
      strokeWidth={weight === "bold" || weight === "fill" ? 2.25 : 2}
      className={className ? `shrink-0 ${className}` : "shrink-0"}
      aria-hidden={rest["aria-label"] ? undefined : true}
      {...rest}
    />
  );
  W.displayName = name;
  return W;
}

export const ArrowDownLeft = /*#__PURE__*/ wrap(L.ArrowDownLeft, "ArrowDownLeft");
export const ArrowLeft = /*#__PURE__*/ wrap(L.ArrowLeft, "ArrowLeft");
export const ArrowRight = /*#__PURE__*/ wrap(L.ArrowRight, "ArrowRight");
export const ArrowSquareOut = /*#__PURE__*/ wrap(L.ExternalLink, "ArrowSquareOut");
export const ArrowUpRight = /*#__PURE__*/ wrap(L.ArrowUpRight, "ArrowUpRight");
export const ArrowsClockwise = /*#__PURE__*/ wrap(L.RefreshCw, "ArrowsClockwise");
export const Bank = /*#__PURE__*/ wrap(L.Landmark, "Bank");
export const Bell = /*#__PURE__*/ wrap(L.Bell, "Bell");
export const Calendar = /*#__PURE__*/ wrap(L.Calendar, "Calendar");
export const CalendarBlank = /*#__PURE__*/ wrap(L.Calendar, "CalendarBlank");
export const CalendarCheck = /*#__PURE__*/ wrap(L.CalendarCheck, "CalendarCheck");
export const CaretRight = /*#__PURE__*/ wrap(L.ChevronRight, "CaretRight");
export const ChatCircleDots = /*#__PURE__*/ wrap(L.MessageCircleMore, "ChatCircleDots");
export const Check = /*#__PURE__*/ wrap(L.Check, "Check");
export const CheckCircle = /*#__PURE__*/ wrap(L.CircleCheck, "CheckCircle");
export const CircleNotch = /*#__PURE__*/ wrap(L.LoaderCircle, "CircleNotch");
export const Coins = /*#__PURE__*/ wrap(L.Coins, "Coins");
export const Copy = /*#__PURE__*/ wrap(L.Copy, "Copy");
export const CreditCard = /*#__PURE__*/ wrap(L.CreditCard, "CreditCard");
export const DownloadSimple = /*#__PURE__*/ wrap(L.Download, "DownloadSimple");
export const Eye = /*#__PURE__*/ wrap(L.Eye, "Eye");
export const EyeSlash = /*#__PURE__*/ wrap(L.EyeOff, "EyeSlash");
export const FilePlus = /*#__PURE__*/ wrap(L.FilePlus, "FilePlus");
export const FileText = /*#__PURE__*/ wrap(L.FileText, "FileText");
export const Funnel = /*#__PURE__*/ wrap(L.Funnel, "Funnel");
export const Gear = /*#__PURE__*/ wrap(L.Settings, "Gear");
export const House = /*#__PURE__*/ wrap(L.House, "House");
export const HouseLine = /*#__PURE__*/ wrap(L.House, "HouseLine");
export const IdentificationCard = /*#__PURE__*/ wrap(L.IdCard, "IdentificationCard");
export const Image = /*#__PURE__*/ wrap(L.Image, "Image");
export const Key = /*#__PURE__*/ wrap(L.KeyRound, "Key");
export const List = /*#__PURE__*/ wrap(L.Menu, "List");
export const Lock = /*#__PURE__*/ wrap(L.Lock, "Lock");
export const LockKeyOpen = /*#__PURE__*/ wrap(L.LockOpen, "LockKeyOpen");
export const MagnifyingGlass = /*#__PURE__*/ wrap(L.Search, "MagnifyingGlass");
export const MagnifyingGlassPlus = /*#__PURE__*/ wrap(L.ZoomIn, "MagnifyingGlassPlus");
export const MapPin = /*#__PURE__*/ wrap(L.MapPin, "MapPin");
export const Medal = /*#__PURE__*/ wrap(L.Medal, "Medal");
export const Megaphone = /*#__PURE__*/ wrap(L.Megaphone, "Megaphone");
export const PaperPlaneTilt = /*#__PURE__*/ wrap(L.Send, "PaperPlaneTilt");
export const Plus = /*#__PURE__*/ wrap(L.Plus, "Plus");
export const PlusCircle = /*#__PURE__*/ wrap(L.CirclePlus, "PlusCircle");
export const Printer = /*#__PURE__*/ wrap(L.Printer, "Printer");
export const QrCode = /*#__PURE__*/ wrap(L.QrCode, "QrCode");
export const Receipt = /*#__PURE__*/ wrap(L.Receipt, "Receipt");
export const ShareNetwork = /*#__PURE__*/ wrap(L.Share2, "ShareNetwork");
export const ShieldCheck = /*#__PURE__*/ wrap(L.ShieldCheck, "ShieldCheck");
export const ShieldWarning = /*#__PURE__*/ wrap(L.ShieldAlert, "ShieldWarning");
export const SignOut = /*#__PURE__*/ wrap(L.LogOut, "SignOut");
export const SpinnerGap = /*#__PURE__*/ wrap(L.LoaderCircle, "SpinnerGap");
export const SquaresFour = /*#__PURE__*/ wrap(L.LayoutGrid, "SquaresFour");
export const Trash = /*#__PURE__*/ wrap(L.Trash, "Trash");
export const UploadSimple = /*#__PURE__*/ wrap(L.Upload, "UploadSimple");
export const User = /*#__PURE__*/ wrap(L.User, "User");
export const UserCircleCheck = /*#__PURE__*/ wrap(L.UserCheck, "UserCircleCheck");
export const UserPlus = /*#__PURE__*/ wrap(L.UserPlus, "UserPlus");
export const UsersThree = /*#__PURE__*/ wrap(L.Users, "UsersThree");
export const Wallet = /*#__PURE__*/ wrap(L.Wallet, "Wallet");
export const WarningCircle = /*#__PURE__*/ wrap(L.CircleExclamationPoint, "WarningCircle");
export const WhatsappLogo = /*#__PURE__*/ wrap(WhatsApp, "WhatsappLogo");
export const WifiSlash = /*#__PURE__*/ wrap(L.WifiOff, "WifiSlash");
export const X = /*#__PURE__*/ wrap(L.X, "X");
export const Clock = /*#__PURE__*/ wrap(L.Clock, "Clock");
export const XCircle = /*#__PURE__*/ wrap(L.CircleX, "XCircle");

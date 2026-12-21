'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { MapPin, X } from 'lucide-react';

export const COUNTRY_OPTIONS = [
  'UAE',
  'India',
  'Saudi Arabia',
  'Oman',
  'Qatar',
  'Bahrain',
  'Kuwait',
  'Other',
] as const;

export const STATES_BY_COUNTRY: Record<string, string[]> = {
  UAE: ['Abu Dhabi', 'Dubai', 'Sharjah', 'Ajman', 'Umm Al Quwain', 'Ras Al Khaimah', 'Fujairah'],
  India: [
    'Kerala',
    'Maharashtra',
    'Karnataka',
    'Tamil Nadu',
    'Delhi',
    'Telangana',
    'Gujarat',
    'Rajasthan',
    'West Bengal',
    'Uttar Pradesh',
    'Andhra Pradesh',
    'Goa',
    'Punjab',
    'Haryana',
    'Madhya Pradesh',
    'Other',
  ],
  'Saudi Arabia': ['Riyadh', 'Jeddah', 'Dammam', 'Mecca', 'Medina', 'Khobar', 'Other'],
  Oman: ['Muscat', 'Salalah', 'Sohar', 'Nizwa', 'Other'],
  Qatar: ['Doha', 'Al Wakrah', 'Al Khor', 'Other'],
  Bahrain: ['Manama', 'Muharraq', 'Riffa', 'Other'],
  Kuwait: ['Kuwait City', 'Hawalli', 'Salmiya', 'Other'],
};

export interface BranchFormData {
  id?: string;
  name: string;
  code?: string | null;
  city?: string | null;
  country?: string | null;
  poBox?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  manager?: string | null;
  tradeLicenseNo?: string | null;
  trnNumber?: string | null;
}

interface BranchFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingBranch?: BranchFormData | null;
  onSave: (data: BranchFormData) => void;
}

export function BranchFormDialog({
  open,
  onOpenChange,
  editingBranch,
  onSave,
}: BranchFormDialogProps) {
  const isEditing = Boolean(editingBranch);

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [country, setCountry] = useState('UAE');
  const [city, setCity] = useState('');
  const [manager, setManager] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [poBox, setPoBox] = useState('');
  const [address, setAddress] = useState('');
  const [tradeLicenseNo, setTradeLicenseNo] = useState('');
  const [trnNumber, setTrnNumber] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingBranch) {
      setName(editingBranch.name || '');
      setCode(editingBranch.code || '');
      setCountry(editingBranch.country || 'UAE');
      setCity(editingBranch.city || '');
      setManager(editingBranch.manager || '');
      setPhone(editingBranch.phone || '');
      setEmail(editingBranch.email || '');
      setPoBox(editingBranch.poBox || '');
      setAddress(editingBranch.address || '');
      setTradeLicenseNo(editingBranch.tradeLicenseNo || '');
      setTrnNumber(editingBranch.trnNumber || '');
    } else {
      setName('');
      setCode('');
      setCountry('UAE');
      setCity('');
      setManager('');
      setPhone('');
      setEmail('');
      setPoBox('');
      setAddress('');
      setTradeLicenseNo('');
      setTrnNumber('');
    }
  }, [open, editingBranch]);

  const currentCountry = country.trim();
  const countryChoices =
    currentCountry && !COUNTRY_OPTIONS.includes(currentCountry as any)
      ? [currentCountry, ...COUNTRY_OPTIONS]
      : [...COUNTRY_OPTIONS];

  const baseStates = STATES_BY_COUNTRY[currentCountry || 'UAE'] || ['Other'];
  const currentCity = city.trim();
  const stateChoices =
    currentCity && !baseStates.includes(currentCity) ? [currentCity, ...baseStates] : baseStates;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Branch name is required.');
      return;
    }
    onSave({
      id: editingBranch?.id || `branch-${Date.now()}`,
      name: name.trim(),
      code: code.trim(),
      country: currentCountry,
      city: currentCity,
      manager: manager.trim(),
      phone: phone.trim(),
      email: email.trim(),
      poBox: poBox.trim(),
      address: address.trim(),
      tradeLicenseNo: tradeLicenseNo.trim(),
      trnNumber: trnNumber.trim(),
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0 overflow-hidden rounded-2xl border-0 shadow-2xl bg-white flex flex-col gap-0 [&>button]:hidden max-h-[90vh]">
        {/* Forest-Green Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-[#1d442d] via-[#2b5e40] to-[#52946c] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/15 flex items-center justify-center shrink-0 text-white">
              <MapPin className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left space-y-0.5 m-0 p-0 pr-0 bg-none">
              <DialogTitle className="text-base font-bold text-white leading-tight">
                {isEditing ? `Edit Branch — ${editingBranch?.name}` : 'Add Office Branch'}
              </DialogTitle>
              <DialogDescription className="text-xs text-emerald-100/90 leading-tight">
                Configure branch location, contact details, and registration numbers.
              </DialogDescription>
            </DialogHeader>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable White Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 bg-white space-y-4">
          <div className="grid grid-cols-12 gap-3">
            <div className="col-span-12 sm:col-span-8 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Branch Name *
              </Label>
              <Input
                placeholder="e.g. Dubai Head Office"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError('');
                }}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
              {error ? <p className="text-[11px] text-red-600 font-medium">{error}</p> : null}
            </div>

            <div className="col-span-12 sm:col-span-4 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Code
              </Label>
              <Input
                placeholder="DXB"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="h-10 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Country
              </Label>
              <Select
                value={currentCountry || undefined}
                onValueChange={(val) => {
                  setCountry(val);
                  const validStates = STATES_BY_COUNTRY[val] || [];
                  if (city.trim() && validStates.length > 0 && !validStates.includes(city.trim())) {
                    setCity('');
                  }
                }}
              >
                <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
                  <SelectValue placeholder="Select country..." />
                </SelectTrigger>
                <SelectContent>
                  {countryChoices.map((c) => (
                    <SelectItem key={c} value={c} className="text-xs">
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                State / Emirate
              </Label>
              <Select value={currentCity || undefined} onValueChange={setCity}>
                <SelectTrigger className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80">
                  <SelectValue placeholder="Select state / emirate..." />
                </SelectTrigger>
                <SelectContent>
                  {stateChoices.map((st) => (
                    <SelectItem key={st} value={st} className="text-xs">
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Manager
              </Label>
              <Input
                placeholder="Contact person"
                value={manager}
                onChange={(e) => setManager(e.target.value)}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Phone
              </Label>
              <Input
                placeholder="+971 ..."
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-8 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Email
              </Label>
              <Input
                placeholder="branch@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-4 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                P.O. Box
              </Label>
              <Input
                placeholder="e.g. 144930"
                value={poBox}
                onChange={(e) => setPoBox(e.target.value)}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Address
              </Label>
              <Input
                placeholder="Building, Street, Area"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-10 text-xs rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                Trade License No.
              </Label>
              <Input
                placeholder="License No."
                value={tradeLicenseNo}
                onChange={(e) => setTradeLicenseNo(e.target.value)}
                className="h-10 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>

            <div className="col-span-12 sm:col-span-6 space-y-1">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                TRN / Tax No.
              </Label>
              <Input
                placeholder="TRN / GST"
                value={trnNumber}
                onChange={(e) => setTrnNumber(e.target.value)}
                className="h-10 text-xs font-mono rounded-xl bg-[#f8fbf9] border-emerald-200/80"
              />
            </div>
          </div>

          {/* Sticky Bottom Footer */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 sticky bottom-0 bg-white">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="rounded-xl px-6 h-10 border-gray-200 text-gray-700 font-bold text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-xl px-6 h-10 bg-[#1d442d] hover:bg-[#163623] text-white font-bold text-xs shadow-sm"
            >
              {isEditing ? 'Save Changes' : 'Add Branch'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

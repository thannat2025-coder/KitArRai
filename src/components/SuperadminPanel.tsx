import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  deleteAccessRequest,
  reviewAccessRequest,
  type AccessRequestRecord,
  type AccessRequestStatus,
} from '../lib/accessControl';

interface SuperadminPanelProps {
  superadminEmail: string;
  requests: AccessRequestRecord[];
  loadError: string | null;
}

type StatusFilter = 'all' | AccessRequestStatus;

export const SuperadminPanel: React.FC<SuperadminPanelProps> = ({
  superadminEmail,
  requests,
  loadError,
}) => {
  const [filter, setFilter] = useState<StatusFilter>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [noteByUid, setNoteByUid] = useState<Record<string, string>>({});
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const r of requests) {
      if (r.status === 'pending') pending += 1;
      else if (r.status === 'approved') approved += 1;
      else if (r.status === 'rejected') rejected += 1;
    }
    return {
      all: requests.length,
      pending,
      approved,
      rejected,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return requests.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (!q) return true;
      return (
        r.emailLower.includes(q) ||
        r.displayName.toLowerCase().includes(q)
      );
    });
  }, [requests, filter, searchTerm]);

  const handleReview = async (targetUid: string, nextStatus: AccessRequestStatus) => {
    setActionError(null);
    setBusyUid(targetUid);
    setConfirmDeleteUid(null);
    try {
      await reviewAccessRequest({
        targetUid,
        status: nextStatus,
        note: noteByUid[targetUid] ?? '',
        reviewerEmail: superadminEmail,
      });
    } catch {
      setActionError('อัปเดตสถานะไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (targetUid: string) => {
    setActionError(null);
    setBusyUid(targetUid);
    try {
      await deleteAccessRequest(targetUid);
      setConfirmDeleteUid(null);
    } catch {
      setActionError('ลบรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setBusyUid(null);
    }
  };

  const formatDate = (d: Date | null) => {
    if (!d) return 'เมื่อสักครู่';
    return d.toLocaleString('th-TH', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="rounded-3xl border border-[#DCE4F2] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#EEF2FF] text-[#3B5BDB]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-play text-xl font-bold text-[#162033]">
                ตรวจสอบและอนุมัติผู้สมัคร (Superadmin)
              </h1>
              <p className="mt-0.5 text-xs text-[#4A5873]">
                บัญชีผู้ดูแล: <span className="font-semibold text-[#162033]">{superadminEmail}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2">
              <p className="text-[11px] font-medium text-[#92400E]">รออนุมัติ</p>
              <p className="text-lg font-bold text-[#B45309]">{counts.pending}</p>
            </div>
            <div className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-3 py-2">
              <p className="text-[11px] font-medium text-[#065F46]">อนุมัติแล้ว</p>
              <p className="text-lg font-bold text-[#0F766E]">{counts.approved}</p>
            </div>
            <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2">
              <p className="text-[11px] font-medium text-[#991B1B]">ปฏิเสธ</p>
              <p className="text-lg font-bold text-[#B91C1C]">{counts.rejected}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'pending', label: `รออนุมัติ (${counts.pending})` },
                { key: 'approved', label: `อนุมัติแล้ว (${counts.approved})` },
                { key: 'rejected', label: `ปฏิเสธ (${counts.rejected})` },
                { key: 'all', label: `ทั้งหมด (${counts.all})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filter === tab.key
                    ? 'bg-[#3B5BDB] text-white'
                    : 'border border-[#DCE4F2] bg-[#F8FAFD] text-[#4A5873] hover:bg-[#EEF2FF]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาอีเมลหรือชื่อ..."
              className="min-h-[38px] w-full rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] pl-9 pr-3 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </section>

      {(loadError || actionError) && (
        <div
          role="alert"
          className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#B91C1C]"
        >
          {actionError || loadError}
        </div>
      )}

      {filteredRequests.length === 0 ? (
        <div className="rounded-3xl border border-[#DCE4F2] bg-white p-10 text-center shadow-sm">
          <p className="text-sm font-medium text-[#4A5873]">
            {filter === 'pending'
              ? 'ยังไม่มีผู้สมัครที่รอการอนุมัติในขณะนี้'
              : 'ไม่พบรายการผู้สมัครในหมวดหมู่นี้'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((item) => {
            const isBusy = busyUid === item.uid;
            const noteValue =
              noteByUid[item.uid] !== undefined ? noteByUid[item.uid] : item.note;

            return (
              <div
                key={item.uid}
                className="rounded-3xl border border-[#DCE4F2] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    {item.photoURL ? (
                      <img
                        src={item.photoURL}
                        alt={item.displayName}
                        className="h-11 w-11 shrink-0 rounded-full border border-[#DCE4F2] object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3B5BDB] text-sm font-bold text-white">
                        {(item.displayName || item.email).charAt(0).toUpperCase()}
                      </span>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-[#162033]">
                          {item.displayName || item.email}
                        </p>
                        {item.status === 'pending' && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] border border-[#FDE68A]">
                            <Clock className="h-3 w-3" />
                            รออนุมัติ
                          </span>
                        )}
                        {item.status === 'approved' && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] border border-[#A7F3D0]">
                            <CheckCircle2 className="h-3 w-3" />
                            อนุมัติแล้ว
                          </span>
                        )}
                        {item.status === 'rejected' && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C] border border-[#FECACA]">
                            <XCircle className="h-3 w-3" />
                            ปฏิเสธ
                          </span>
                        )}
                      </div>

                      <p className="break-all text-xs font-medium text-[#3B5BDB]">
                        {item.email}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        ส่งคำขอเมื่อ: {formatDate(item.requestedAt)}
                        {item.reviewedBy ? ` · ตรวจโดย ${item.reviewedBy}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(item.uid, 'approved')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0D625B] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserCheck className="h-3.5 w-3.5" />
                        )}
                        <span>ยืนยันรับเข้าใช้งาน</span>
                      </button>
                    )}

                    {item.status !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleReview(item.uid, 'rejected')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <UserX className="h-3.5 w-3.5" />
                        )}
                        <span>{item.status === 'approved' ? 'ถอดสิทธิ์' : 'ปฏิเสธ'}</span>
                      </button>
                    )}

                    {item.status !== 'pending' &&
                      (confirmDeleteUid === item.uid ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item.uid)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteUid(null)}
                            className="inline-flex min-h-[38px] items-center rounded-xl border border-[#DCE4F2] bg-white px-2.5 py-1.5 text-xs text-[#4A5873] hover:bg-[#F8FAFD]"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteUid(item.uid)}
                          title="ลบประวัติคำขอ"
                          aria-label="ลบประวัติคำขอ"
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F8FAFD] px-2.5 py-2 text-xs font-medium text-[#4A5873] hover:bg-[#F1F5F9] disabled:opacity-60"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ))}
                  </div>
                </div>

                <div className="mt-3">
                  <input
                    type="text"
                    maxLength={300}
                    value={noteValue}
                    onChange={(e) =>
                      setNoteByUid((prev) => ({
                        ...prev,
                        [item.uid]: e.target.value,
                      }))
                    }
                    placeholder="หมายเหตุสำหรับผู้สมัคร (ไม่บังคับ) เช่น เหตุผลหรือข้อมูลเพิ่มเติม..."
                    className="min-h-[36px] w-full rounded-xl border border-[#E2E8F5] bg-[#F8FAFD] px-3 py-1.5 text-xs text-[#162033] placeholder:text-[#94A3B8] focus:border-[#3B5BDB] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

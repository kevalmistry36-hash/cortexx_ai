import React, { useState, useEffect, useMemo } from 'react';
import { Student, Course, AdmissionLetterRecord } from '../types';
import { INSTITUTE_PROFILE } from '../constants/initialData';
import {
  getAdmissionLetters,
  saveAdmissionLetter,
  ensureAdmissionLetterForStudent,
  isStudentDeactivated,
} from '../services/storage';
import { downloadAdmissionLetterAsPdf } from '../utils/pdfExport';
import { sendAdmissionLetterEmail, getSmtpConfig } from '../services/emailService';
import { CortexxLogo } from './CortexxLogo';
import {
  FileText,
  Download,
  Printer,
  Share2,
  Mail,
  Search,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  X,
  Send,
  GraduationCap,
  Calendar,
  UserCheck,
  Sparkles,
} from 'lucide-react';

interface AdmissionLettersViewProps {
  students: Student[];
  courses: Course[];
  onOpenAddStudent?: () => void;
  theme?: 'dark' | 'light';
}

export const AdmissionLettersView: React.FC<AdmissionLettersViewProps> = ({
  students,
  courses,
  onOpenAddStudent,
  theme = 'dark',
}) => {
  const [letters, setLetters] = useState<AdmissionLetterRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'pending'>('all');

  // Active letter in A4 Preview / Design Modal
  const [activeLetter, setActiveLetter] = useState<AdmissionLetterRecord | null>(null);
  const [isEditingInModal, setIsEditingInModal] = useState(false);

  // Editable fields inside the letter designer
  const [editBatchStart, setEditBatchStart] = useState('');
  const [editBatchTiming, setEditBatchTiming] = useState('');
  const [editMentor, setEditMentor] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Status feedback banner
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  // Sync admission letter records for all enrolled students
  useEffect(() => {
    const activeStudents = students.filter(s => !isStudentDeactivated(s.id, s.name));
    const syncedList: AdmissionLetterRecord[] = activeStudents.map(stu =>
      ensureAdmissionLetterForStudent(stu)
    );
    const allStored = getAdmissionLetters();
    const map = new Map<string, AdmissionLetterRecord>();
    allStored.forEach(l => map.set(l.studentId, l));
    syncedList.forEach(l => map.set(l.studentId, l));

    // Only keep letters for active enrolled students sorted newest first
    const validIds = new Set(activeStudents.map(s => s.id));
    const finalLetters = Array.from(map.values()).filter(l => validIds.has(l.studentId));
    setLetters(finalLetters);
  }, [students, courses]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4500);
  };

  const getCourseModules = (letter: AdmissionLetterRecord): string[] => {
    const matched = courses.find(
      c => c.id === letter.courseId || c.name.toLowerCase() === letter.courseName.toLowerCase()
    );
    return matched?.modules || courses[0]?.modules || [];
  };

  const openLetterDesigner = (letter: AdmissionLetterRecord, startInEditMode = false) => {
    setActiveLetter(letter);
    setEditBatchStart(letter.batchStartDate || letter.enrollmentDate);
    setEditBatchTiming(letter.batchTiming || '7:00 PM - 8:30 PM IST (Mon - Sat)');
    setEditMentor(letter.assignedMentor || 'Keval');
    setEditNotes(letter.notes || 'Official Course Admission & Welcome Letter');
    setIsEditingInModal(startInEditMode);
  };

  const handleSaveCustomization = () => {
    if (!activeLetter) return;
    const updated: AdmissionLetterRecord = {
      ...activeLetter,
      batchStartDate: editBatchStart || activeLetter.enrollmentDate,
      batchTiming: editBatchTiming.trim() || '7:00 PM - 8:30 PM IST (Mon - Sat)',
      assignedMentor: editMentor.trim() || 'Keval',
      notes: editNotes.trim(),
    };
    const saved = saveAdmissionLetter(updated);
    setActiveLetter(saved);
    setLetters(prev => prev.map(l => (l.studentId === saved.studentId ? saved : l)));
    setIsEditingInModal(false);
    showToast(`Admission Letter ${saved.letterNumber} updated and synced to cloud.`);
  };

  const markLetterDispatched = (
    letter: AdmissionLetterRecord,
    via: 'PDF' | 'WhatsApp' | 'Email' | 'Print'
  ): AdmissionLetterRecord => {
    const updated: AdmissionLetterRecord = {
      ...letter,
      status: via === 'PDF' || via === 'Print' ? 'issued' : 'sent',
      sentVia: via,
      sentAt: new Date().toISOString().split('T')[0],
    };
    const saved = saveAdmissionLetter(updated);
    setLetters(prev => prev.map(l => (l.studentId === saved.studentId ? saved : l)));
    if (activeLetter?.studentId === saved.studentId) {
      setActiveLetter(saved);
    }
    return saved;
  };

  const handleDownloadPdf = (letter: AdmissionLetterRecord) => {
    try {
      const modules = getCourseModules(letter);
      downloadAdmissionLetterAsPdf(letter, modules);
      markLetterDispatched(letter, 'PDF');
      showToast(`Downloaded A4 Admission Letter PDF (${letter.letterNumber}) for ${letter.studentName}.`);
    } catch (err) {
      console.error('Failed to generate Admission Letter PDF:', err);
      window.print();
    }
  };

  const handlePrintLetter = (letter: AdmissionLetterRecord) => {
    if (!activeLetter || activeLetter.studentId !== letter.studentId) {
      openLetterDesigner(letter, false);
      setTimeout(() => {
        markLetterDispatched(letter, 'Print');
        window.print();
      }, 250);
    } else {
      markLetterDispatched(letter, 'Print');
      window.print();
    }
  };

  const handleWhatsAppSend = (letter: AdmissionLetterRecord) => {
    const cleanPhone = (letter.studentPhone || '').replace(/\D/g, '');
    const fullPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`;
    const feeStatusLabel =
      letter.paymentStatus === 'paid'
        ? 'PAID IN FULL'
        : letter.paymentStatus === 'partially_paid'
        ? `PARTIALLY PAID (₹${letter.amountPaid.toLocaleString('en-IN')})`
        : 'PENDING';

    const message =
      `🎓 *OFFICIAL COURSE ADMISSION LETTER*\n` +
      `*${INSTITUTE_PROFILE.name}* — _"${INSTITUTE_PROFILE.tagline}"_\n\n` +
      `Dear *${letter.studentName}*,\n` +
      `Congratulations! Your admission into *${letter.courseName}* is officially confirmed.\n\n` +
      `📄 *Admission Letter No:* ${letter.letterNumber}\n` +
      `🆔 *Student ID:* ${letter.studentId}\n` +
      `🔖 *Enrollment No:* ${letter.enrollmentId}\n` +
      `📚 *Course Enrolled:* ${letter.courseName} (${letter.courseDuration} · ${letter.courseMode})\n` +
      `📅 *Batch Start Date:* ${letter.batchStartDate || letter.enrollmentDate}\n` +
      `⏰ *Session Timing:* ${letter.batchTiming || '7:00 PM - 8:30 PM IST'}\n` +
      `👨‍🏫 *Academic Lead / Mentor:* ${letter.assignedMentor || 'Keval'}\n` +
      `💳 *Tuition Fee Status:* ₹${letter.agreedFee.toLocaleString('en-IN')} (${feeStatusLabel})\n\n` +
      `Welcome aboard! We look forward to guiding you through hands-on AI tools, automation, and real-world projects.\n\n` +
      `📞 ${INSTITUTE_PROFILE.phone} | 🌐 ${INSTITUTE_PROFILE.website}`;

    markLetterDispatched(letter, 'WhatsApp');
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`, '_blank');
    showToast(`Opened WhatsApp Admission Letter dispatch for ${letter.studentName}.`);
  };

  const handleEmailSend = async (letter: AdmissionLetterRecord) => {
    const studentEmail = (letter.studentEmail || '').trim();
    if (!studentEmail) {
      showToast(`No email address recorded for ${letter.studentName}.`);
      return;
    }

    const smtp = getSmtpConfig();
    if (smtp.pass && smtp.user) {
      setIsSendingEmail(true);
      showToast(`Sending Admission Letter ${letter.letterNumber} to ${studentEmail}...`);
      try {
        const res = await sendAdmissionLetterEmail(letter, studentEmail);
        if (res.success) {
          markLetterDispatched(letter, 'Email');
        }
        showToast(res.message);
      } catch (err: any) {
        showToast(`Email dispatch error: ${err?.message || 'Failed'}`);
      } finally {
        setIsSendingEmail(false);
      }
      return;
    }

    // Mail client fallback
    const subject = `Official Course Admission Letter (${letter.letterNumber}) - Cortexx AI Institute`;
    const body = `Dear ${letter.studentName},

Congratulations and welcome to Cortexx AI Institute ("Where Thinking Meets Technology")!

We are pleased to officially confirm your admission into the ${letter.courseName} (${letter.courseDuration}, ${letter.courseMode}).

========================================
OFFICIAL ADMISSION PARTICULARS
========================================
Admission Letter Ref : ${letter.letterNumber}
Student ID           : ${letter.studentId}
Enrollment Number    : ${letter.enrollmentId}
Course Admitted      : ${letter.courseName}
Duration & Mode      : ${letter.courseDuration} (${letter.courseMode})
Batch Start Date     : ${letter.batchStartDate || letter.enrollmentDate}
Session Timing       : ${letter.batchTiming || '7:00 PM - 8:30 PM IST'}
Academic Mentor      : ${letter.assignedMentor || 'Keval'}
Course Tuition Fee   : ₹${letter.agreedFee.toLocaleString('en-IN')} (Paid: ₹${letter.amountPaid.toLocaleString('en-IN')})
${letter.notes ? `\nOrientation Note     : ${letter.notes}` : ''}

Warm regards,
Director of Admissions
Cortexx AI Institute
Phone: ${INSTITUTE_PROFILE.phone} | Website: ${INSTITUTE_PROFILE.website}`;

    markLetterDispatched(letter, 'Email');
    window.location.href = `mailto:${encodeURIComponent(studentEmail)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;
    showToast(`Opened email client for ${studentEmail}.`);
  };

  // Filtered letters
  const filteredLetters = useMemo(() => {
    return letters.filter(l => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        l.studentName.toLowerCase().includes(q) ||
        l.studentId.toLowerCase().includes(q) ||
        l.enrollmentId.toLowerCase().includes(q) ||
        l.letterNumber.toLowerCase().includes(q) ||
        l.courseName.toLowerCase().includes(q) ||
        l.studentPhone.includes(q);

      const matchesCourse =
        courseFilter === 'all' ||
        l.courseId === courseFilter ||
        l.courseName.toLowerCase() === courseFilter.toLowerCase();

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'sent' && (l.status === 'sent' || l.status === 'issued')) ||
        (statusFilter === 'pending' && l.status === 'pending');

      return matchesSearch && matchesCourse && matchesStatus;
    });
  }, [letters, searchQuery, courseFilter, statusFilter]);

  const totalCount = letters.length;
  const sentCount = letters.filter(l => l.status === 'sent' || l.status === 'issued').length;
  const pendingCount = letters.filter(l => l.status === 'pending').length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800/80 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-[#587731] dark:text-[#8CB752] font-bold">
            <GraduationCap className="w-4 h-4" />
            <span>Academic Directorate · Official Enrollment Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#243315] dark:text-white mt-1">
            Course Admission Letters
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Generate, customize, download A4 PDF, and send official Course Admission &amp; Welcome Letters to newly enrolled students.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {onOpenAddStudent && (
            <button
              onClick={onOpenAddStudent}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#587731] hover:bg-[#486228] text-[#FAF6EE] shadow-md transition-all cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>+ New Student Enrollment</span>
            </button>
          )}
        </div>
      </div>

      {/* Status Notification Toast */}
      {toastMessage && (
        <div className="p-3.5 rounded-xl bg-[#587731] text-[#FAF6EE] text-xs sm:text-sm font-bold shadow-lg flex items-center justify-between animate-fadeIn">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMessage}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="p-1 hover:bg-black/20 rounded-lg cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            theme === 'light'
              ? 'bg-[#FAF6EE] border-[#DCD1B0] text-[#243315]'
              : 'bg-[#182214] border-[#2C3D21] text-neutral-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">Total Enrolled Students</span>
            <FileText className="w-4 h-4 text-[#587731] dark:text-[#8CB752]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums mt-2">{totalCount}</div>
          <div className="text-xs opacity-75 mt-1">Auto-generated official admission letters</div>
        </div>

        <div
          className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            theme === 'light'
              ? 'bg-[#FAF6EE] border-[#DCD1B0] text-[#243315]'
              : 'bg-[#182214] border-[#2C3D21] text-neutral-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">Letters Issued / Sent</span>
            <CheckCircle2 className="w-4 h-4 text-[#587731] dark:text-[#8CB752]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums mt-2 text-[#587731] dark:text-[#8CB752]">
            {sentCount}
          </div>
          <div className="text-xs opacity-75 mt-1">Dispatched via A4 PDF, WhatsApp, or Email</div>
        </div>

        <div
          className={`p-4 sm:p-5 rounded-2xl border transition-all ${
            theme === 'light'
              ? 'bg-[#FAF6EE] border-[#DCD1B0] text-[#243315]'
              : 'bg-[#182214] border-[#2C3D21] text-neutral-100'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-75">Pending Dispatch</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums mt-2 text-amber-600 dark:text-amber-400">
            {pendingCount}
          </div>
          <div className="text-xs opacity-75 mt-1">New admissions ready for PDF / WhatsApp send</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div
        className={`p-4 rounded-2xl border space-y-3 ${
          theme === 'light'
            ? 'bg-[#FAF6EE] border-[#DCD1B0]'
            : 'bg-[#182214] border-[#2C3D21]'
        }`}
      >
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Search by student name, Admission Letter No (COR-ADM), Enrollment ID, or phone..."
              className={`w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl border focus:outline-none transition-colors ${
                theme === 'light'
                  ? 'bg-white border-[#DCD1B0] text-[#243315] placeholder-neutral-400 focus:border-[#587731]'
                  : 'bg-[#11180E] border-[#2C3D21] text-neutral-100 placeholder-neutral-500 focus:border-[#587731]'
              }`}
            />
          </div>

          {/* Status Filter Buttons (Unified Olive Style) */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: 'all', label: `All Letters (${totalCount})` },
                { id: 'sent', label: `Issued / Sent (${sentCount})` },
                { id: 'pending', label: `Pending (${pendingCount})` },
              ] as const
            ).map(tab => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#587731] text-[#FAF6EE] shadow-sm border border-[#486228]'
                      : theme === 'light'
                      ? 'bg-[#F5EFDF] text-[#243315] hover:bg-[#587731]/15 border border-[#DCD1B0]'
                      : 'bg-[#11180E] text-neutral-300 hover:bg-[#587731]/20 border border-[#2C3D21]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Course Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-1">
          <span className="text-[11px] font-bold uppercase tracking-wider opacity-70 mr-1">Course Filter:</span>
          <button
            onClick={() => setCourseFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              courseFilter === 'all'
                ? 'bg-[#587731] text-[#FAF6EE]'
                : theme === 'light'
                ? 'bg-[#F5EFDF] text-[#243315] hover:bg-[#587731]/15'
                : 'bg-[#11180E] text-neutral-300 hover:bg-[#587731]/20'
            }`}
          >
            All Courses
          </button>
          {courses.map(c => (
            <button
              key={c.id}
              onClick={() => setCourseFilter(c.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                courseFilter === c.id
                  ? 'bg-[#587731] text-[#FAF6EE]'
                  : theme === 'light'
                  ? 'bg-[#F5EFDF] text-[#243315] hover:bg-[#587731]/15'
                  : 'bg-[#11180E] text-neutral-300 hover:bg-[#587731]/20'
              }`}
            >
              {c.name} (₹{c.fee.toLocaleString('en-IN')})
            </button>
          ))}
        </div>
      </div>

      {/* Course Enrolled Students Admission Letter Table */}
      <div
        className={`rounded-2xl border overflow-hidden shadow-sm ${
          theme === 'light'
            ? 'bg-[#FAF6EE] border-[#DCD1B0]'
            : 'bg-[#182214] border-[#2C3D21]'
        }`}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-[#DCD1B0] dark:border-[#2C3D21] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#243315] dark:text-white">
              Enrolled Student Admission Letters Register
            </h2>
            <p className="text-xs opacity-75">
              Click <strong>Design / View PDF</strong> to preview the official A4 letter or <strong>PDF / WhatsApp / Email</strong> to send immediately.
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-[#587731] dark:text-[#8CB752]">
            Showing {filteredLetters.length} of {totalCount} enrolled students
          </span>
        </div>

        {filteredLetters.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <FileText className="w-10 h-10 mx-auto text-[#587731] opacity-60" />
            <div className="text-base font-bold">No Admission Letters Found</div>
            <p className="text-xs opacity-75 max-w-md mx-auto">
              When new students enroll in any course, their official Admission Letter is automatically prepared here for PDF export and dispatch.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                      theme === 'light'
                        ? 'bg-[#F5EFDF] border-[#DCD1B0] text-[#243315]'
                        : 'bg-[#11180E] border-[#2C3D21] text-neutral-300'
                    }`}
                  >
                    <th className="py-3.5 px-4">Letter Ref &amp; ID</th>
                    <th className="py-3.5 px-4">Enrolled Student</th>
                    <th className="py-3.5 px-4">Admitted Course</th>
                    <th className="py-3.5 px-4">Batch &amp; Mentor</th>
                    <th className="py-3.5 px-4">Letter Status</th>
                    <th className="py-3.5 px-4 text-right">Send / Export Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCD1B0]/60 dark:divide-[#2C3D21]">
                  {filteredLetters.map(letter => {
                    const isDispatched = letter.status === 'sent' || letter.status === 'issued';
                    return (
                      <tr
                        key={letter.id}
                        className="hover:bg-[#587731]/5 transition-colors text-xs sm:text-sm"
                      >
                        <td className="py-3.5 px-4 font-mono">
                          <div className="font-bold text-[#587731] dark:text-[#8CB752]">
                            {letter.letterNumber}
                          </div>
                          <div className="text-[11px] opacity-75 mt-0.5">
                            {letter.enrollmentId}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#243315] dark:text-white">
                            {letter.studentName}
                          </div>
                          <div className="text-xs opacity-75 font-mono mt-0.5">
                            +91 {letter.studentPhone} {letter.studentEmail ? `· ${letter.studentEmail}` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-bold text-[#243315] dark:text-neutral-100">
                            {letter.courseName}
                          </div>
                          <div className="text-xs opacity-75 mt-0.5">
                            {letter.courseDuration} · {letter.courseMode} · ₹{letter.agreedFee.toLocaleString('en-IN')}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 text-xs font-semibold">
                            <Calendar className="w-3.5 h-3.5 text-[#587731]" />
                            <span>Start: {letter.batchStartDate || letter.enrollmentDate}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] opacity-80 mt-0.5">
                            <UserCheck className="w-3.5 h-3.5 text-[#587731]" />
                            <span>Mentor: {letter.assignedMentor || 'Keval'}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {isDispatched ? (
                            <div className="inline-flex flex-col">
                              <span className="text-xs font-bold text-[#587731] dark:text-[#8CB752]">
                                ✓ {letter.status === 'sent' ? 'Sent' : 'Issued'} ({letter.sentVia || 'PDF'})
                              </span>
                              {letter.sentAt && (
                                <span className="text-[10px] font-mono opacity-70">
                                  on {letter.sentAt}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                              Pending Dispatch
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            <button
                              onClick={() => openLetterDesigner(letter, false)}
                              title="Preview & Design Admission Letter"
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#587731] hover:bg-[#486228] text-[#FAF6EE] transition-colors cursor-pointer shadow-2xs"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Design / View</span>
                            </button>

                            <button
                              onClick={() => handleDownloadPdf(letter)}
                              title="Download Official A4 PDF Admission Letter"
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                                theme === 'light'
                                  ? 'bg-white border-[#587731] text-[#243315] hover:bg-[#587731] hover:text-[#FAF6EE]'
                                  : 'bg-[#11180E] border-[#587731] text-neutral-100 hover:bg-[#587731] hover:text-[#FAF6EE]'
                              }`}
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>

                            <button
                              onClick={() => handleWhatsAppSend(letter)}
                              title="Send Admission Letter via WhatsApp"
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </button>

                            <button
                              onClick={() => handleEmailSend(letter)}
                              disabled={isSendingEmail}
                              title="Send Admission Letter via Email"
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-sky-700 hover:bg-sky-600 text-white transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Email</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View (Optimized for Mobile Viewport) */}
            <div className="md:hidden divide-y divide-[#DCD1B0]/60 dark:divide-[#2C3D21]">
              {filteredLetters.map(letter => {
                const isDispatched = letter.status === 'sent' || letter.status === 'issued';
                return (
                  <div key={letter.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono font-bold text-[#587731] dark:text-[#8CB752]">
                          {letter.letterNumber} · {letter.enrollmentId}
                        </div>
                        <div className="text-base font-extrabold text-[#243315] dark:text-white mt-0.5">
                          {letter.studentName}
                        </div>
                        <div className="text-xs font-mono opacity-75">
                          +91 {letter.studentPhone}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg ${
                          isDispatched
                            ? 'bg-[#587731]/15 text-[#587731] dark:text-[#8CB752]'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isDispatched ? `✓ ${letter.sentVia || 'Issued'}` : 'Pending'}
                      </span>
                    </div>

                    <div
                      className={`p-3 rounded-xl text-xs space-y-1 border ${
                        theme === 'light'
                          ? 'bg-[#F5EFDF] border-[#DCD1B0]'
                          : 'bg-[#11180E] border-[#2C3D21]'
                      }`}
                    >
                      <div className="font-bold">{letter.courseName}</div>
                      <div className="opacity-80">
                        Duration: {letter.courseDuration} ({letter.courseMode}) · Fee: ₹{letter.agreedFee.toLocaleString('en-IN')}
                      </div>
                      <div className="opacity-80">
                        Start Date: {letter.batchStartDate || letter.enrollmentDate} · Mentor: {letter.assignedMentor || 'Keval'}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                      <button
                        onClick={() => openLetterDesigner(letter, false)}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold bg-[#587731] text-[#FAF6EE] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View / Design</span>
                      </button>

                      <button
                        onClick={() => handleDownloadPdf(letter)}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                          theme === 'light'
                            ? 'bg-white border-[#587731] text-[#243315]'
                            : 'bg-[#11180E] border-[#587731] text-white'
                        }`}
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download PDF</span>
                      </button>

                      <button
                        onClick={() => handleWhatsAppSend(letter)}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold bg-emerald-700 text-white cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>

                      <button
                        onClick={() => handleEmailSend(letter)}
                        disabled={isSendingEmail}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold bg-sky-700 text-white cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Send Email</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* A4 Official Admission Letter Designer & Preview Modal */}
      {activeLetter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto animate-fadeIn">
          <div className="relative w-full max-w-3xl my-auto">
            {/* Top Floating Action Bar */}
            <div className="sticky top-2 z-20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-3 mb-3 bg-neutral-900/95 border border-neutral-800 rounded-xl shadow-xl no-print gap-2.5">
              <div className="flex items-center justify-between sm:justify-start gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#8CB752]">
                    {activeLetter.letterNumber}
                  </span>
                  <span className="text-neutral-600">·</span>
                  <span className="text-xs text-neutral-200 font-bold truncate max-w-[180px]">
                    {activeLetter.studentName}
                  </span>
                </div>
                <button
                  onClick={() => setActiveLetter(null)}
                  className="sm:hidden p-1.5 text-neutral-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-end gap-1.5 sm:gap-2 flex-wrap">
                <button
                  onClick={() => setIsEditingInModal(prev => !prev)}
                  className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                    isEditingInModal
                      ? 'bg-amber-600 text-white border-amber-500'
                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border-neutral-700'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingInModal ? 'Close Editor' : 'Customize Letter'}</span>
                </button>

                <button
                  onClick={() => handleEmailSend(activeLetter)}
                  disabled={isSendingEmail}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </button>

                <button
                  onClick={() => handleWhatsAppSend(activeLetter)}
                  className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>

                <button
                  onClick={() => handlePrintLetter(activeLetter)}
                  className="hidden xs:flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                <button
                  onClick={() => handleDownloadPdf(activeLetter)}
                  className="flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 bg-[#587731] hover:bg-[#486228] text-[#FAF6EE] text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-md"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>

                <button
                  onClick={() => setActiveLetter(null)}
                  className="hidden sm:inline-flex p-1.5 text-neutral-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors ml-1 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Collapsible Customization Drawer inside Modal (Hidden on Print) */}
            {isEditingInModal && (
              <div className="mb-3 p-4 bg-neutral-900/95 border border-[#587731] rounded-xl shadow-xl no-print space-y-3 text-neutral-100 animate-fadeIn">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#8CB752]">
                    Customize Admission Letter Particulars
                  </span>
                  <button
                    onClick={handleSaveCustomization}
                    className="px-3 py-1.5 bg-[#587731] hover:bg-[#486228] text-[#FAF6EE] text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Save &amp; Apply Changes
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                      Batch Start Date
                    </label>
                    <input
                      type="date"
                      value={editBatchStart}
                      onChange={e => setEditBatchStart(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-neutral-950 border border-neutral-700 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                      Session Timing
                    </label>
                    <input
                      type="text"
                      value={editBatchTiming}
                      onChange={e => setEditBatchTiming(e.target.value)}
                      placeholder="7:00 PM - 8:30 PM IST (Mon - Sat)"
                      className="w-full px-3 py-2 text-xs rounded-lg bg-neutral-950 border border-neutral-700 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                      Academic Lead / Mentor
                    </label>
                    <select
                      value={editMentor}
                      onChange={e => setEditMentor(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg bg-neutral-950 border border-neutral-700 text-white"
                    >
                      <option value="Keval">Keval (Phase 1 Lead)</option>
                      <option value="Hiren">Hiren (Phase 2 Lead)</option>
                      <option value="Shweta">Shweta (Phase 3 Lead)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-neutral-400 mb-1">
                    Orientation / Special Welcome Note
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={e => setEditNotes(e.target.value)}
                    placeholder="Official Course Admission & Welcome Letter"
                    className="w-full px-3 py-2 text-xs rounded-lg bg-neutral-950 border border-neutral-700 text-white"
                  />
                </div>
              </div>
            )}

            {/* High-Contrast A4 Printable Official Admission Letter Sheet */}
            <div
              className="a4-print-container bg-white text-black rounded-lg shadow-2xl p-5 sm:p-10 font-sans select-text border-2 border-black"
              style={{ minHeight: '297mm', color: '#000000' }}
            >
              {/* 1. Letterhead Header */}
              <div className="flex flex-col sm:flex-row items-start justify-between border-b-2 border-black pb-5 gap-4">
                <div>
                  <CortexxLogo size="md" showTagline={true} inverted={true} />
                  <div className="mt-2.5 text-xs text-black space-y-0.5 font-medium">
                    <p className="font-bold text-black">
                      Office of Admissions &amp; Academic Affairs · Applied AI Training Center
                    </p>
                    <p className="text-black">
                      Phone: {INSTITUTE_PROFILE.phone} · Email: {INSTITUTE_PROFILE.email}
                    </p>
                    <p className="text-black">
                      {INSTITUTE_PROFILE.address} · {INSTITUTE_PROFILE.website}
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right">
                  <div className="text-xl sm:text-2xl font-black tracking-tight uppercase text-black font-mono">
                    Admission Letter
                  </div>
                  <div className="mt-1.5 text-xs font-mono space-y-0.5 text-black">
                    <div>
                      <span className="font-semibold">Letter Ref: </span>
                      <span className="font-bold">{activeLetter.letterNumber}</span>
                    </div>
                    <div>
                      <span className="font-semibold">Enrollment Date: </span>
                      <span className="font-bold">{activeLetter.enrollmentDate}</span>
                    </div>
                    <div>
                      <span className="font-semibold">Enrollment No: </span>
                      <span className="font-bold">{activeLetter.enrollmentId}</span>
                    </div>
                    <div className="pt-1">
                      <span className="inline-block px-2.5 py-0.5 border-2 border-black text-[11px] font-black uppercase tracking-wider text-black">
                        Admission Confirmed
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. Recipient Block & Formal Subject */}
              <div className="mt-5 space-y-3">
                <div className="text-xs text-black">
                  <div className="font-bold uppercase tracking-wider text-[11px]">
                    To (Admitted Student):
                  </div>
                  <div className="text-base font-black text-black mt-0.5">
                    {activeLetter.studentName}
                  </div>
                  <div className="font-mono text-xs text-black mt-0.5">
                    Student ID: <strong>{activeLetter.studentId}</strong> · Mobile: <strong>+91 {activeLetter.studentPhone}</strong>{' '}
                    {activeLetter.studentEmail ? `· Email: ${activeLetter.studentEmail}` : ''}
                  </div>
                </div>

                <div className="p-2.5 border-2 border-black bg-neutral-100 text-xs sm:text-sm font-black uppercase tracking-wide text-black">
                  Subject: Official Confirmation of Course Admission — {activeLetter.courseName}
                </div>
              </div>

              {/* 3. Formal Welcome Letter Prose */}
              <div className="mt-5 space-y-3 text-xs sm:text-sm leading-relaxed text-black">
                <p className="font-bold text-black">Dear {activeLetter.studentName},</p>
                <p>
                  Congratulations and welcome to <strong>{INSTITUTE_PROFILE.name}</strong>! We are pleased to officially confirm your admission and enrollment into the{' '}
                  <strong>{activeLetter.courseName}</strong> ({activeLetter.courseDuration}, {activeLetter.courseMode} Program).
                </p>
                <p>
                  Our curriculum is engineered around hands-on implementation—guiding you through modern AI productivity ecosystems, prompt engineering, generative media, workflow automation, and real-world projects. Below are your official enrollment particulars and academic schedule:
                </p>
              </div>

              {/* 4. Two-Column Enrollment & Academic Schedule Table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 border-2 border-black my-5 text-xs text-black">
                <div className="p-3.5 border-b-2 sm:border-b-0 sm:border-r-2 border-black space-y-1.5">
                  <div className="font-black uppercase tracking-wider text-[11px] border-b border-black pb-1 mb-2">
                    Student &amp; Enrollment Particulars
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Student Name:</span>
                    <span className="font-mono text-right">{activeLetter.studentName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Student ID:</span>
                    <span className="font-mono text-right">{activeLetter.studentId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Enrollment ID:</span>
                    <span className="font-mono text-right">{activeLetter.enrollmentId}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Course Admitted:</span>
                    <span className="font-bold text-right">{activeLetter.courseName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Duration &amp; Mode:</span>
                    <span className="font-mono text-right">
                      {activeLetter.courseDuration} ({activeLetter.courseMode})
                    </span>
                  </div>
                </div>

                <div className="p-3.5 space-y-1.5">
                  <div className="font-black uppercase tracking-wider text-[11px] border-b border-black pb-1 mb-2">
                    Academic Schedule &amp; Fee Summary
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Batch Start Date:</span>
                    <span className="font-mono font-bold text-right">
                      {activeLetter.batchStartDate || activeLetter.enrollmentDate}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Session Timing:</span>
                    <span className="font-mono text-right">
                      {activeLetter.batchTiming || '7:00 PM - 8:30 PM IST'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Academic Mentor:</span>
                    <span className="font-bold text-right">
                      {activeLetter.assignedMentor || 'Keval'} (Academic Lead)
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Course Tuition Fee:</span>
                    <span className="font-mono font-bold text-right">
                      ₹{activeLetter.agreedFee.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="font-bold">Fee Clearance:</span>
                    <span className="font-mono font-bold uppercase text-right">
                      {activeLetter.paymentStatus === 'paid'
                        ? 'PAID IN FULL'
                        : activeLetter.paymentStatus === 'partially_paid'
                        ? `PARTIAL (Paid ₹${activeLetter.amountPaid.toLocaleString('en-IN')})`
                        : 'PENDING / DUE'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 5. Approved Course Curriculum Modules */}
              <div className="border-2 border-black p-3.5 my-5 text-xs text-black">
                <div className="font-black uppercase tracking-wider text-[11px] border-b border-black pb-1.5 mb-2.5">
                  Approved Course Curriculum &amp; Practical Training Modules
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 font-medium">
                  {getCourseModules(activeLetter).map((mod, idx) => (
                    <div key={idx} className="text-black">
                      • {mod}
                    </div>
                  ))}
                </div>
              </div>

              {/* 6. Academic Onboarding Guidelines */}
              <div className="border-2 border-black p-3.5 my-5 text-xs text-black space-y-1.5">
                <div className="font-black uppercase tracking-wider text-[11px] border-b border-black pb-1 mb-2">
                  Academic Onboarding &amp; Certification Guidelines
                </div>
                <p>
                  <strong>1. Attendance &amp; Live Labs:</strong> Please join live online sessions on time and complete weekly hands-on AI assignments.
                </p>
                <p>
                  <strong>2. Certification Clearance:</strong> An official QR-verified Course Completion Certificate is awarded upon module and tuition fee completion.
                </p>
                <p>
                  <strong>3. Orientation Note:</strong>{' '}
                  {activeLetter.notes ||
                    'Quote your Enrollment ID in all academic or fee correspondence with the institute office.'}
                </p>
              </div>

              {/* 7. Signatory Footer */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-8 mt-6 border-t-2 border-black text-xs text-black items-end">
                <div className="space-y-1">
                  <p className="font-medium">
                    We wish you an inspiring and transformative learning journey.
                  </p>
                  <p className="font-bold">
                    Issued under the authority of {INSTITUTE_PROFILE.name}.
                  </p>
                  <p className="font-mono text-[11px]">
                    Verification Ref: {activeLetter.letterNumber} · {activeLetter.enrollmentId}
                  </p>
                </div>

                <div className="text-left sm:text-right flex flex-col items-start sm:items-end">
                  <div className="w-48 border-b-2 border-black mb-2"></div>
                  <div className="font-black uppercase tracking-wider text-xs">
                    Director of Admissions
                  </div>
                  <div className="text-[11px] font-semibold">
                    Academic &amp; Enrollment Directorate · {INSTITUTE_PROFILE.name}
                  </div>
                </div>
              </div>

              {/* 8. Official Bottom Tagline */}
              <div className="mt-8 pt-3 border-t border-black text-center text-[10px] font-mono uppercase tracking-widest font-bold text-black">
                Where Thinking Meets Technology · {INSTITUTE_PROFILE.website} · {INSTITUTE_PROFILE.phone}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

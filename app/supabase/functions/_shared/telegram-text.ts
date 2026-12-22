/* The words of the Telegram messages, and the buttons under them. No Deno here, so the plain checks
   (tools/telegram.test.mjs) can run it as it is.

   A message about a request holds its kind, one name, an address with only its first letter, and the clinic a decision
   would list or open: the database hands over nothing else (fx_telegram_pending, migration 0052). Plain text, no
   markup. A name is somebody's typing: anything Telegram would turn into a link or a mention is taken apart. */

export const PORTAL = 'https://my.facerinna.com/portal/#';
export type TLang = 'en' | 'ms' | 'zh';
type Three = readonly [en: string, ms: string, zh: string];
export const say = (l: unknown, t: Three): string => t[l === 'ms' ? 1 : l === 'zh' ? 2 : 0];

export type TKind = 'staff' | 'doctor' | 'assessor' | 'clinic' | 'study';
export interface Pending { task: string; chat_id: number; lang: string; kind: TKind; who: string; mail: string; clinic: string; can_approve: boolean }

const TITLE: Record<TKind, Three> = {
  staff: ['Asks for staff access', 'Meminta akses kakitangan', '申请员工权限'],
  doctor: ['Doctor asks for the doctor workspace', 'Doktor memohon ruang kerja doktor', '医生申请医生工作区'],
  assessor: ['Assessor asks for the doctor workspace', 'Penilai memohon ruang kerja doktor', '评估员申请医生工作区'],
  clinic: ['Proposed clinic', 'Klinik yang dicadangkan', '提议的诊所'],
  study: ['Asks to open a case study', 'Meminta akses kajian kes', '申请查看个案研究'],
};
const PAGE: Record<TKind, string> = { staff: '/admin/inbox', doctor: '/admin/inbox', assessor: '/admin/inbox', clinic: '/admin/inbox', study: '/admin/inbox' };

/** One line of somebody else's typing, made harmless: no control characters, no link, no mention, no command. */
export function plain(v: unknown, max = 80): string {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/[@/\\<>:]/g, ' ').replace(/\.(?=\S)/g, '. ').replace(/\s+/g, ' ').trim().slice(0, max);
}
const mailLine = (v: unknown) => { const m = /^(.)\*\*\*@([A-Za-z0-9.-]{1,120})$/.exec(String(v ?? '')); return m ? `${plain(m[1])}***@${m[2]}` : ''; };

export function requestText(p: Pending): string {
  const l = p.lang; const name = plain(p.who) || say(l, ['(no name)', '(tiada nama)', '（无姓名）']);
  const lines = [say(l, TITLE[p.kind] ?? TITLE.staff)];
  if (p.kind === 'clinic') lines.push(`${say(l, ['Clinic', 'Klinik', '诊所'])}: ${plain(p.clinic, 160)}`, `${say(l, ['Proposed by', 'Dicadangkan oleh', '提议人'])}: ${name}`);
  else lines.push(name);
  const m = mailLine(p.mail); if (m) lines.push(m);
  if (p.kind === 'staff') lines.push('', say(l, ['Approving here makes them staff with no areas open. Open areas on Members.', 'Kelulusan di sini menjadikan mereka kakitangan tanpa bahagian dibuka. Buka bahagian di halaman Ahli.', '在此批准后，对方成为员工，但不开放任何区域。请在“成员”页面开放区域。']));
  if (p.kind === 'doctor' || p.kind === 'assessor') lines.push(p.can_approve
    ? `${say(l, ['Clinic', 'Klinik', '诊所'])}: ${plain(p.clinic, 160)}`
    : say(l, ['No listed clinic is chosen yet, so this can only be approved in the portal.', 'Belum ada klinik tersenarai yang dipilih, jadi ini hanya boleh diluluskan dalam portal.', '尚未选择列表中的诊所，因此只能在门户中批准。']),
    '', p.kind === 'doctor' ? say(l, ['Check the MMC register in the portal first.', 'Semak daftar MPM dalam portal dahulu.', '请先在门户中核对马来西亚医药理事会名册。']) : say(l, ['Check their qualification in the portal first.', 'Semak kelayakan mereka dalam portal dahulu.', '请先在门户中核对其资历。']));
  return lines.join('\n');
}

export interface Button { text: string; callback_data?: string; url?: string }
const openButton = (l: unknown, page: string): Button => ({ text: say(l, ['Open in portal', 'Buka dalam portal', '在门户中打开']), url: PORTAL + page });
/** The first set: Approve (only when it can be), Decline, Open in portal. The data is a letter and the task's random id. */
export function askButtons(l: unknown, task: string, kind: TKind, canApprove: boolean): Button[][] {
  const doctorOnlyPortal = (kind === 'doctor' || kind === 'assessor') && !canApprove;
  return [...(doctorOnlyPortal ? [] : [[{ text: say(l, ['Approve', 'Luluskan', '批准']), callback_data: `a:${task}` }, { text: say(l, ['Decline', 'Tolak', '拒绝']), callback_data: `d:${task}` }]]), [openButton(l, PAGE[kind] ?? '/admin/inbox')]];
}
/** After Decline: it asks once more. */
export const sureButtons = (l: unknown, task: string): Button[][] => [[{ text: say(l, ['Yes, decline', 'Ya, tolak', '是的，拒绝']), callback_data: `n:${task}` }, { text: say(l, ['Go back', 'Kembali', '返回']), callback_data: `b:${task}` }]];
export const portalButton = (l: unknown): Button[][] => [[openButton(l, '/admin/inbox')]];

export function countsText(l: unknown, testimonials: number, data: number): string {
  const lines = [say(l, ['Waiting in the portal:', 'Menunggu dalam portal:', '门户中等待处理：'])];
  if (testimonials > 0) lines.push(`${say(l, ['Testimonials to review', 'Testimoni untuk disemak', '待审核的见证'])}: ${testimonials}`);
  if (data > 0) lines.push(`${say(l, ['Personal data requests', 'Permintaan data peribadi', '个人资料请求'])}: ${data}`);
  return lines.join('\n');
}

export type Result = 'approved' | 'declined' | 'already' | 'old' | 'changed' | 'off' | 'stopped' | 'noclinic' | 'refused' | 'error';
const RESULTS: Record<Result, Three> = {
  approved: ['Approved by you.', 'Diluluskan oleh anda.', '已由您批准。'],
  declined: ['Declined by you.', 'Ditolak oleh anda.', '已由您拒绝。'],
  already: ['This was already decided.', 'Ini sudah diputuskan.', '此请求已有决定。'],
  old: ['This button is more than seven days old. Decide in the portal.', 'Butang ini sudah lebih tujuh hari. Putuskan dalam portal.', '此按钮已超过七天。请在门户中决定。'],
  changed: ['The clinic changed after this message. Look at it in the portal.', 'Klinik ini berubah selepas mesej ini dihantar. Lihat dalam portal.', '此消息发出后，诊所资料已更改。请在门户中查看。'],
  off: ['Telegram approvals are switched off.', 'Kelulusan melalui Telegram dimatikan.', 'Telegram 审批已关闭。'],
  stopped: ['This chat is not connected to an admin.', 'Sembang ini tidak disambungkan kepada admin.', '此聊天未连接到管理员。'],
  noclinic: ['Choose a clinic in the portal first.', 'Pilih klinik dalam portal dahulu.', '请先在门户中选择诊所。'],
  refused: ['The portal refused this. Decide it there.', 'Portal menolak tindakan ini. Putuskan di sana.', '门户拒绝了此操作。请在门户中决定。'],
  error: ['It did not go through. Try again, or use the portal.', 'Tidak berjaya. Cuba lagi, atau gunakan portal.', '操作未成功。请重试，或使用门户。'],
};
export const resultText = (l: unknown, r: string): string => say(l, RESULTS[r as Result] ?? RESULTS.error);
/** Finished for good: the buttons go, and the message says how it ended. */
export const isFinal = (r: string) => ['approved', 'declined', 'already', 'old', 'changed', 'noclinic', 'refused', 'stopped'].includes(r);

export const HELLO: Three = ['Connected. Requests that wait for an admin will be sent here while Telegram approvals are switched on. Send /stop to disconnect.',
  'Disambungkan. Permintaan yang menunggu admin akan dihantar ke sini selagi kelulusan melalui Telegram dihidupkan. Hantar /stop untuk memutuskan sambungan.',
  '已连接。只要 Telegram 审批处于开启状态，等待管理员处理的请求就会发送到这里。发送 /stop 可断开连接。'];
export const BYE: Three = ['Disconnected. Nothing more will be sent here.', 'Sambungan diputuskan. Tiada lagi yang akan dihantar ke sini.', '已断开连接。不会再向此处发送任何内容。'];
export const TEST: Three = ['This is a test message from the FACERINNA portal.', 'Ini mesej ujian daripada portal FACERINNA.', '这是来自 FACERINNA 门户的测试消息。'];
/* before a chat is connected its language is not known: both languages of the portal's staff, one after the other */
export const STRANGER = 'That code is not right, or is more than ten minutes old. Get a new one in the portal: Admin > Scripts > Telegram.\nKod itu salah, atau sudah lebih sepuluh minit. Dapatkan kod baharu dalam portal: Admin > Skrip > Telegram.';
export const HOWTO = 'This bot is for FACERINNA admins. Connect it from the portal: Admin > Scripts > Telegram.\nBot ini untuk admin FACERINNA. Sambungkannya dari portal: Admin > Skrip > Telegram.';

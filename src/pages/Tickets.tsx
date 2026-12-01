
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
  Search,
  Check,
  Circle,
  LoaderCircle,
  RefreshCw,
  Send,
  X,
  Paperclip,
  Download,
  FileImage,
  FileText,
} from "lucide-react";

import { useAuth } from "../contexts/AuthContext";
import type { Ticket, TicketTimeState } from "../types/types";
import { useGetUsersQuery } from "../lib/api/users/users-api";
import {
  useAddTicketCommentMutation,
  useAssignTicketMutation,
  useChangeTicketStatusMutation,
  useGetTicketQuery,
  useGetTicketsQuery,
} from "../lib/api/tickets/tickets-api";

import { toClientTicket } from "../lib/api/tickets/ticket-mappers";
import type {
  ApiTicketStatus,
  TicketApiAttachment,
} from "../lib/api/tickets/types";
import { getApiErrorMessage } from "../lib/api/error-message";
import { hasRole } from "../utils/role-access";
import {
  PRIORITY_SELECTED_CLASS,
  TICKET_PRIORITY_OPTIONS,
  getPriorityTextClass,
  toApiPriority,
  type SelectableTicketPriority,
} from "../lib/api/tickets/ticket-priority";

import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "../components/ui/drawer";
import Dropdown from "../components/Dropdown";

interface TicketView extends Ticket {
  department: string;
  requester: string;
  assignee: string;
  device: string;
  deviceName: string;
  group: TicketTimeState;
}

const VALID_STATUSES: ApiTicketStatus[] = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "WAITING_ON_USER",
  "RESOLVED",
  "CLOSED",
];

const STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In progress",
  WAITING_ON_USER: "Waiting on user",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
  UNASSIGNED: "Unassigned",
};

function isApiTicketStatus(value: string | null): value is ApiTicketStatus {
  return VALID_STATUSES.includes(value as ApiTicketStatus);
}

function toApiStatus(status: string): ApiTicketStatus | undefined {
  const entry = Object.entries(STATUS_LABELS).find(([, label]) => label === status)
  return entry?.[0] as ApiTicketStatus | undefined
}

function toDisplayStatus(status: string): string {
  const normalized = status.trim().toUpperCase().replace(/[\s-]+/g, "_");

  if (STATUS_LABELS[normalized]) {
    return STATUS_LABELS[normalized];
  }

  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function toDisplayValue(value: string): string {
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function toView(ticket: Ticket): TicketView {
  return {
    ...ticket,
    status: toDisplayStatus(ticket.status) as Ticket["status"],
    department: ticket.requesterDepartment ?? "—",
    requester: ticket.requesterName ?? "Unknown",
    assignee: ticket.assigneeName ?? "Unassigned",
    device: ticket.deviceTag ?? "—",
    deviceName: ticket.deviceName ?? "—",
    group: ticket.timeState,
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;

  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;

  return `${(kb / 1024).toFixed(1)} MB`;
}

const groupStyles: Record<TicketTimeState, { dot: string }> = {
  Breached: {
    dot: "bg-red-600",
  },
  "Not overdue": {
    dot: "bg-slate-400",
  },
};

const slaStyles: Record<TicketTimeState, string> = {
  Breached: "bg-red-100 text-red-700",
  "Not overdue": "bg-slate-100 text-slate-600",
};

const initials = (name = "") =>
  name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <Dropdown
      value={value}
      onChange={onChange}
      placeholder={label}
      ariaLabel={label}
      options={options.map((option) => ({ value: option, label: option }))}
    />
  );
}

function TicketRow({
  ticket,
  selected,
  onClick,
}: {
  ticket: TicketView;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`w-full rounded-[20px] border p-4 text-left transition-all ${
        selected
          ? "border-blue-500 bg-white shadow-[0_0_0_3px_rgba(59,130,246,0.13)]"
          : "border-transparent bg-white hover:border-blue-200 hover:shadow-sm"
      }`}
    >
      <div className="flex items-center gap-3">
        <Circle
          size={25}
          className="shrink-0 text-blue-600"
          strokeWidth={2}
        />

        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-slate-900">
            {ticket.title}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold text-slate-800">
              {ticket.id}
            </span>

            <span className="rounded-md bg-slate-100 px-2 py-1 text-slate-500">
              {toDisplayValue(ticket.type)} · {toDisplayValue(ticket.category)}
            </span>

            <span className="text-slate-500">
              {ticket.requester} · {ticket.department}
            </span>
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          <span
            className={`text-xs font-bold ${getPriorityTextClass(ticket.priority)}`}
          >
            ▪ {ticket.priority}
          </span>

          <span
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${slaStyles[ticket.group]}`}
          >
            {ticket.sla}
          </span>

          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">
            {ticket.assignee === "Unassigned"
              ? "—"
              : initials(ticket.assignee)}
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2 pl-9 sm:hidden">
        <span
          className={`text-xs font-semibold ${getPriorityTextClass(ticket.priority)}`}
        >
          {ticket.priority}
        </span>

        <span
          className={`rounded-full px-2 py-1 text-xs ${slaStyles[ticket.group]}`}
        >
          {ticket.sla}
        </span>
      </div>
    </button>
  );
}

function TicketAttachments({
  ticketId,
  attachments,
}: {
  ticketId: string;
  attachments: TicketApiAttachment[];
}) {
  if (attachments.length === 0) return null;

  return (
    <div className="mt-5">
      <div className="mb-3 flex items-center gap-2">
        <Paperclip size={16} className="text-slate-500" />

        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
          Attachments ({attachments.length})
        </h3>
      </div>

      <div className="space-y-2">
        {attachments.map((attachment) => {
          const isImage = attachment.mimeType.startsWith("image/");

          const downloadUrl =
            `/api/v1/tickets/${encodeURIComponent(ticketId)}` +
            `/attachments/${encodeURIComponent(attachment.id)}/download`;

          return (
            <div
              key={attachment.id}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                {isImage ? (
                  <FileImage size={19} />
                ) : (
                  <FileText size={19} />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className="truncate text-sm font-semibold text-slate-800"
                  title={attachment.fileName}
                >
                  {attachment.fileName}
                </p>

                <p className="mt-0.5 text-xs text-slate-500">
                  {formatFileSize(attachment.fileSize)}
                </p>
              </div>

              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={attachment.fileName}
                aria-label={`Download ${attachment.fileName}`}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-blue-50 hover:text-blue-600"
              >
                <Download size={17} />
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TicketDetails({
  ticket,
  attachments,
  attachmentTicketId,
  onComment,
  onStatusChange,
  onAssign,
  isSaving,
  error,
}: {
  ticket: TicketView | undefined;
  attachments: TicketApiAttachment[];
  attachmentTicketId: string;
  onComment: (body: string, isInternal: boolean) => Promise<void>;
  onStatusChange: (
    status: ApiTicketStatus,
    resolutionNote?: string,
  ) => Promise<void>;
  onAssign: (
    assigneeId: string,
    suggestedPriority?: SelectableTicketPriority,
  ) => Promise<void>;
  isSaving: boolean;
  error?: string;
}) {
  const { user } = useAuth();
  const isAdmin = user ? hasRole(user, "IT Admin") : false;

  const {
    data: usersData,
    isLoading: isLoadingTechnicians,
    isError: techniciansError,
  } = useGetUsersQuery(undefined, {
    skip: !isAdmin,
  });

  // Include active technicians and the currently logged-in admin.
  // This allows an admin to assign a ticket to himself.
  const assignableUsers = (usersData?.users ?? []).filter(
    (candidate) =>
      candidate.isActive &&
      (candidate.role === "TECHNICIAN" || candidate.id === user?.id),
  );

  const [selectedAssigneeId, setSelectedAssigneeId] = useState("");
  const currentPriority = ticket ? toApiPriority(ticket.priority) : undefined;

  const [selectedPriority, setSelectedPriority] = useState<
    SelectableTicketPriority | ""
  >(currentPriority ?? "");

  const [assignNotice, setAssignNotice] = useState("");
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [message, setMessage] = useState("");
  const [resolutionNote, setResolutionNote] = useState("");

  if (!ticket) return null;

  const isStaff = user?.role === "Technician" || (user ? hasRole(user, "IT Admin") : false);
  const canWorkTicket = isStaff && ticket.assigneeId === user?.id;
  const canResolveTicket = ticket.status === "In progress" && canWorkTicket;

  const runAction = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      // The mutation error is displayed by the parent component.
    }
  };

  const addMessage = async () => {
    if (!message.trim() || isSaving) return;

    try {
      await onComment(message.trim(), mode === "note");
      setMessage("");
    } catch {
      // Preserve the message so the user can retry.
    }
  };

  return (
    <section className="flex min-h-full flex-col bg-white p-5 sm:p-7">
      {canResolveTicket && (
        <div className="sticky top-0 z-10 -mx-5 mb-5 flex flex-col gap-2 border-b border-slate-100 bg-white px-5 py-3 sm:-mx-7 sm:flex-row sm:items-center sm:justify-end sm:px-7">
          <input
            value={resolutionNote}
            onChange={(event) => setResolutionNote(event.target.value)}
            placeholder="Resolution note required"
            aria-label="Resolution note"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm sm:max-w-xs"
          />

          <button
            type="button"
            onClick={() =>
              void runAction(() =>
                onStatusChange("RESOLVED", resolutionNote.trim()),
              )
            }
            disabled={!resolutionNote.trim() || isSaving}
            className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-lime-400 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-lime-500 disabled:opacity-50"
          >
            <Check size={17} />
            Resolve
          </button>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
          {toDisplayStatus(ticket.status)}
        </span>

        <span
          className={`text-xs font-semibold ${getPriorityTextClass(ticket.priority)}`}
        >
          {ticket.priority} priority
        </span>
      </div>

      <h2 className="text-2xl font-bold tracking-tight text-slate-950">
        {ticket.title}
      </h2>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Response</p>
          <p className="mt-1 font-bold text-emerald-600">
            {ticket.response}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 p-4">
          <p className="text-sm text-slate-500">Resolution</p>
          <p className="mt-1 font-bold text-slate-800">
            {ticket.resolution}
          </p>
        </div>
      </div>

      <div className="mt-3 rounded-2xl border border-slate-200 p-4">
        <p className="text-sm text-slate-500">SLA status</p>

        <p
          className={`mt-1 font-semibold ${
            ticket.group === "Breached" ? "text-red-700" : "text-slate-700"
          }`}
        >
          {ticket.sla}
        </p>
      </div>

      <div className="my-5 grid grid-cols-[105px_1fr] gap-y-3 text-sm sm:grid-cols-[125px_1fr]">
        <span className="text-slate-500">Requested by</span>
        <strong>
          {ticket.requester} · {ticket.department}
        </strong>

        <span className="text-slate-500">Assigned to</span>
        <strong>{ticket.assignee}</strong>

        <span className="text-slate-500">Type</span>
        <strong>
          {toDisplayValue(ticket.type)} · {toDisplayValue(ticket.category)}
        </strong>

        <span className="text-slate-500">Device</span>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-lime-300 px-2 py-1 font-mono text-xs font-semibold text-slate-900">
            {ticket.device}
          </span>

          <span className="font-medium text-blue-600">
            {ticket.deviceName}
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        {ticket.description}
      </div>

      <TicketAttachments
        ticketId={attachmentTicketId}
        attachments={attachments}
      />

      <div className="mt-5">
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
          History
        </h3>

        <div className="space-y-3">
          {ticket.history.map((item, index) => (
            <div key={index} className="flex items-start gap-3 text-sm">
              <span className="shrink-0 font-mono text-slate-500">
                {item.time}
              </span>

              <p
                className={`leading-5 ${
                  item.note
                    ? "rounded-md bg-amber-100 px-2 py-1 text-amber-900"
                    : "text-slate-700"
                }`}
              >
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setMode("reply")}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              mode === "reply"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500"
            }`}
          >
            Reply to requester
          </button>

          {isStaff && (
            <button
              type="button"
              onClick={() => setMode("note")}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${
                mode === "note"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              Internal note
            </button>
          )}
        </div>

        <p className="mb-2 mt-2 text-xs text-slate-500">
          {mode === "note"
            ? "Only IT staff will see this note"
            : "Your response will be visible to the requester"}
        </p>

        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={
            mode === "note"
              ? "Write a note for the IT team"
              : "Write a reply to the requester"
          }
          rows={3}
          className="w-full resize-y rounded-2xl border border-slate-200 bg-amber-50/60 p-4 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />

        <button
          type="button"
          onClick={() => void addMessage()}
          disabled={!message.trim() || isSaving}
          className="mt-2 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send size={15} />
          Send {mode === "note" ? "note" : "reply"}
        </button>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-6">
        {ticket.status === "Assigned" && canWorkTicket && (
          <button
            type="button"
            onClick={() => void runAction(() => onStatusChange("IN_PROGRESS"))}
            disabled={isSaving}
            className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Start work
          </button>
        )}

        {ticket.status === "In progress" && canWorkTicket && (
          <>
            <button
              type="button"
              onClick={() =>
                void runAction(() => onStatusChange("WAITING_ON_USER"))
              }
              disabled={isSaving}
              className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              Waiting on user
            </button>

          </>
        )}

        {ticket.status === "Waiting on user" && canWorkTicket && (
          <button
            type="button"
            onClick={() => void runAction(() => onStatusChange("IN_PROGRESS"))}
            disabled={isSaving}
            className="rounded-full border border-slate-200 px-5 py-3 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
          >
            Resume work
          </button>
        )}

        {ticket.status === "Unassigned" &&
          !ticket.assigneeId &&
          user?.role === "Technician" && (
            <button
              type="button"
              onClick={() => void runAction(() => onAssign(user.id))}
              disabled={isSaving}
              className="rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isSaving ? "Taking ticket..." : "Take ticket"}
            </button>
          )}

        {isAdmin && ["Unassigned", "Assigned"].includes(ticket.status) && (
          <div className="flex w-full flex-col gap-3 rounded-2xl border border-slate-200 p-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {ticket.assigneeId ? "Review and reassign" : "Review and assign"}
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Confirm the priority, then select an active technician or
                assign the ticket to yourself.
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600">
                Priority{" "}
                <span className="font-normal text-slate-500">
                  (currently{" "}
                  <strong className={getPriorityTextClass(ticket.priority)}>
                    {ticket.priority}
                  </strong>
                  )
                </span>
              </p>

              <div
                role="radiogroup"
                aria-label="Ticket priority"
                className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {TICKET_PRIORITY_OPTIONS.map((option) => {
                  const isSelected = selectedPriority === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedPriority(option.value);
                        setAssignNotice("");
                      }}
                      disabled={isSaving}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${
                        isSelected
                          ? PRIORITY_SELECTED_CLASS[option.value]
                          : `border-slate-200 bg-white hover:bg-slate-50 ${getPriorityTextClass(option.label)}`
                      }`}
                    >
                      {option.label}

                      {option.value === currentPriority && (
                        <span className="block text-[10px] font-medium opacity-70">
                          Current
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoadingTechnicians ? (
              <p className="text-sm text-slate-500">
                Loading assignable users...
              </p>
            ) : techniciansError ? (
              <p role="alert" className="text-sm text-red-600">
                Could not load assignable users. Please try again.
              </p>
            ) : assignableUsers.length === 0 ? (
              <p className="text-sm text-slate-500">
                No active technicians or eligible users are available.
              </p>
            ) : (
              <>
                <Dropdown
                  value={selectedAssigneeId || ticket.assigneeId || ""}
                  onChange={(value) => {
                    setSelectedAssigneeId(value);
                    setAssignNotice("");
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                >
                  <option value="" disabled>
                    Select an assignee
                  </option>

                  {assignableUsers.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.fullName}
                      {candidate.id === user?.id
                        ? " · You (IT Admin)"
                        : ` · ${candidate.department?.name ?? "No department"}`}
                    </option>
                  ))}
                </Dropdown>

                <button
                  type="button"
                  onClick={() =>
                    void runAction(async () => {
                      const nextAssigneeId =
                        selectedAssigneeId || ticket.assigneeId || "";

                      const priorityToSend =
                        selectedPriority && selectedPriority !== currentPriority
                          ? selectedPriority
                          : undefined;

                      setAssignNotice("");

                      await onAssign(nextAssigneeId, priorityToSend);

                      setSelectedAssigneeId("");

                      setAssignNotice(
                        priorityToSend
                          ? `Saved. Priority set to ${
                              TICKET_PRIORITY_OPTIONS.find(
                                (option) => option.value === priorityToSend,
                              )?.label ?? priorityToSend
                            }.`
                          : "Ticket assigned.",
                      );
                    })
                  }
                  disabled={
                    isSaving ||
                    !(selectedAssigneeId || ticket.assigneeId) ||
                    ((selectedAssigneeId || ticket.assigneeId) ===
                      ticket.assigneeId &&
                      (!selectedPriority || selectedPriority === currentPriority))
                  }
                  className="w-fit rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving
                    ? "Saving..."
                    : ticket.assigneeId &&
                        (selectedAssigneeId || ticket.assigneeId) ===
                          ticket.assigneeId
                      ? "Save priority"
                      : ticket.assigneeId
                        ? "Reassign ticket"
                        : "Assign ticket"}
                </button>

                {assignNotice && (
                  <p role="status" className="text-sm text-emerald-700">
                    {assignNotice}
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {ticket.status === "Resolved" && (
          <p className="text-sm text-slate-500">
            Waiting for the requester to confirm or reopen.
          </p>
        )}

        {ticket.status === "Closed" && (
          <p className="text-sm text-slate-500">
            This ticket has been closed.
          </p>
        )}
      </div>
    </section>
  );
}

export default function TicketPage({
  technicianView = false,
}: {
  technicianView?: boolean;
}) {
  const { user } = useAuth();
  const assigneeId = user?.id ?? "";

  const [searchParams, setSearchParams] = useSearchParams();

  const requestedTicketId = searchParams.get("ticket");
  const requestedQueue = searchParams.get("queue");
  const requestedStatus = searchParams.get("status");

  const initialTab =
    requestedQueue === "unassigned"
      ? "Unassigned"
      : requestedQueue === "mine"
        ? "Mine"
        : technicianView
          ? "Mine"
          : "All open";

  const [selectedId, setSelectedId] = useState(requestedTicketId ?? "");
  const [tab, setTab] = useState(initialTab);

  const [department, setDepartment] = useState("");
  const [priority, setPriority] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");

  const isUnassignedTab = tab === "Unassigned";
  const isMineTab = tab === "Mine";

  const statusFilter = isApiTicketStatus(requestedStatus)
    ? requestedStatus
    : undefined;

  const listArgs = {
    page: 1,
    pageSize: 100,

    ...(search ? { q: search } : {}),
    ...(statusFilter ? { status: statusFilter } : {}),

    ...(toApiPriority(priority)
      ? { priority: toApiPriority(priority) }
      : {}),

    ...(category ? { category } : {}),

    ...(isMineTab && assigneeId ? { assigneeId } : {}),

    ...(isUnassignedTab ? { assigneeId: "unassigned" as const } : {}),
  };

  const listQuery = useGetTicketsQuery(listArgs);

  const availableTickets = useMemo(
    () => (listQuery.data?.data ?? []).map(toClientTicket).map(toView),
    [listQuery.data],
  );

  const filteredTickets = useMemo(() => {
    return availableTickets.filter((ticket) => {
      const isOpen =
        ticket.status !== "Resolved" && ticket.status !== "Closed";

      const matchesTab =
        tab === "All open"
          ? statusFilter
            ? true
            : isOpen
          : tab === "Mine"
            ? ticket.assigneeId === assigneeId && isOpen
            : tab === "Unassigned"
              ? !ticket.assigneeId && isOpen
              : true;

      const matchesDepartment =
        !department || ticket.department === department;

      const matchesPriority =
        !priority || ticket.priority === priority;

      const matchesCategory =
        !category || ticket.category === category;

      const matchesType =
        !type || ticket.type === type;

      const matchesSearch = `${ticket.title} ${ticket.id} ${ticket.requester}`
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesOverdue =
        requestedQueue !== "overdue" || ticket.timeState === "Breached";

      return (
        matchesTab &&
        matchesDepartment &&
        matchesPriority &&
        matchesCategory &&
        matchesType &&
        matchesSearch &&
        matchesOverdue
      );
    });
  }, [
    availableTickets,
    tab,
    assigneeId,
    department,
    priority,
    category,
    type,
    search,
    statusFilter,
    requestedQueue,
  ]);

  const activeTicketId = requestedTicketId ?? selectedId;

  const detailQuery = useGetTicketQuery(activeTicketId ?? "", {
    skip: !activeTicketId,
  });

  const [addComment, commentState] = useAddTicketCommentMutation();
  const [changeStatus, statusState] = useChangeTicketStatusMutation();
  const [assignTicket, assignState] = useAssignTicketMutation();

  const isSaving =
    commentState.isLoading ||
    statusState.isLoading ||
    assignState.isLoading;

  const mutationError =
    commentState.error ?? statusState.error ?? assignState.error;

  const errorMessage = mutationError
    ? getApiErrorMessage(
        mutationError,
        "Ticket action failed. Please try again.",
      )
    : undefined;

  const selectedTicket = detailQuery.currentData
    ? toView(toClientTicket(detailQuery.currentData))
    : filteredTickets.find((ticket) => ticket.id === activeTicketId);

  const attachments = detailQuery.currentData?.attachments ?? [];

  // Use the database ID for attachment download routes.
  const attachmentTicketId =
    detailQuery.currentData?.id ?? selectedTicket?.serverId ?? "";

  const groups: TicketTimeState[] = ["Breached", "Not overdue"];

  const updateSearchParams = (updates: {
    ticket?: string | null;
    queue?: string | null;
    status?: string | null;
  }) => {
    const nextParams = new URLSearchParams(searchParams);

    Object.entries(updates).forEach(([key, value]) => {
      if (value) {
        nextParams.set(key, value);
      } else {
        nextParams.delete(key);
      }
    });

    setSearchParams(nextParams);
  };

  const handleTabChange = (nextTab: string) => {
    setTab(nextTab);
    setSelectedId("");

    updateSearchParams({
      ticket: null,
      status: null,
      queue:
        nextTab === "Unassigned"
          ? "unassigned"
          : nextTab === "Mine"
            ? "mine"
            : null,
    });
  };

  const handleTicketSelect = (ticketId: string) => {
    setSelectedId(ticketId);
    updateSearchParams({ ticket: ticketId });
  };

  const handleCloseDetails = () => {
    setSelectedId("");
    updateSearchParams({ ticket: null });
  };

  return (
    <main className="min-h-full bg-[#f4f6fc]">
      <div className="mx-auto max-w-[1800px]">
        <section className="min-h-full min-w-0 bg-[#f4f6fc] p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-[#101a3b]">
                {technicianView ? "My tickets" : "Tickets"}
              </h1>

              <p className="mt-1 text-sm text-slate-500">
                {listQuery.isLoading
                  ? "Loading tickets..."
                  : `${filteredTickets.length} tickets displayed`}
              </p>
            </div>

            <div className="flex rounded-full bg-white p-1">
              {["Unassigned", "Mine", "All open"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => handleTabChange(item)}
                  className={`rounded-full px-3 py-2 text-xs font-semibold transition sm:px-4 ${
                    tab === item
                      ? "bg-[#101a50] text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Dropdown
              value={department}
              onChange={setDepartment}
              className="rounded-full border border-blue-100 bg-blue-100 px-4 py-2.5 text-sm text-blue-800 outline-none"
            >
              <option value="">All departments</option>

              {["Finance", "Admin", "Operations", "HR", "Security", "IT"].map(
                (item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ),
              )}
            </Dropdown>

            <Filter
              label="Priority"
              value={priority}
              onChange={setPriority}
              options={["Critical", "High", "Medium", "Low"]}
            />

            <Filter
              label="Category"
              value={category}
              onChange={setCategory}
              options={[
                "PC hardware",
                "Network",
                "Accessories",
                "Printer",
                "Accounts",
              ]}
            />

            <Filter
              label="Type"
              value={type}
              onChange={setType}
              options={["Problem", "Request"]}
            />

            <div className="relative w-full sm:ml-auto sm:w-48">
              <Search
                size={16}
                className="absolute left-3 top-3 text-slate-400"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tickets..."
                className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-400"
              />
            </div>
          </div>

          <div className="mt-6 space-y-6">
            {listQuery.isFetching && !listQuery.isLoading && (
              <p role="status" className="text-sm text-slate-500">
                Updating tickets...
              </p>
            )}

            {listQuery.isLoading ? (
              <p
                role="status"
                className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-sm text-slate-500"
              >
                <LoaderCircle
                  size={16}
                  className="animate-spin"
                  aria-hidden="true"
                />
                Loading tickets...
              </p>
            ) : listQuery.isError ? (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center"
              >
                <p className="text-sm text-red-800">
                  {getApiErrorMessage(
                    listQuery.error,
                    "Tickets could not be loaded. Check your connection and try again.",
                  )}
                </p>

                <button
                  type="button"
                  onClick={() => void listQuery.refetch()}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-100"
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Retry
                </button>
              </div>
            ) : filteredTickets.length > 0 ? (
              isUnassignedTab ? (
                <div className="space-y-3">
                  {filteredTickets.map((ticket) => (
                    <TicketRow
                      key={ticket.id}
                      ticket={ticket}
                      selected={activeTicketId === ticket.id}
                      onClick={() => handleTicketSelect(ticket.id)}
                    />
                  ))}
                </div>
              ) : (
                groups.map((group) => {
                  const groupTickets = filteredTickets.filter(
                    (ticket) => ticket.group === group,
                  );

                  if (!groupTickets.length) return null;

                  return (
                    <div key={group}>
                      <div className="mb-2 flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${groupStyles[group].dot}`}
                        />

                        <h3 className="text-sm font-bold text-slate-800">
                          {group}
                        </h3>

                        <span className="text-sm text-slate-500">
                          {groupTickets.length}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {groupTickets.map((ticket) => (
                          <TicketRow
                            key={ticket.id}
                            ticket={ticket}
                            selected={activeTicketId === ticket.id}
                            onClick={() => handleTicketSelect(ticket.id)}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500">
                {isUnassignedTab
                  ? "There are currently no unassigned tickets."
                  : "No tickets match your filters."}
              </div>
            )}
          </div>
        </section>
      </div>

      <Drawer
        swipeDirection="right"
        open={Boolean(activeTicketId)}
        onOpenChange={(open) => {
          if (!open) handleCloseDetails();
        }}
      >
        <DrawerContent className="h-full w-full max-w-none rounded-l-2xl rounded-r-none border-l border-slate-200 bg-white p-0 sm:max-w-xl">
          <DrawerHeader className="flex flex-row items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 text-left">
            <div>
              <DrawerTitle className="text-lg font-bold text-[#0B184C]">
                Ticket details
              </DrawerTitle>

              <DrawerDescription className="text-xs text-slate-500">
                View ticket information, communicate with the requester and
                manage its status.
              </DrawerDescription>
            </div>

            <DrawerClose
              aria-label="Close ticket details"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X size={18} aria-hidden="true" />
            </DrawerClose>
          </DrawerHeader>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {detailQuery.isLoading ||
            (detailQuery.isFetching && !detailQuery.currentData) ? (
              <div
                role="status"
                className="flex min-h-48 items-center justify-center text-sm text-slate-500"
              >
                <LoaderCircle
                  className="mr-2 animate-spin"
                  size={18}
                  aria-hidden="true"
                />
                Loading ticket details...
              </div>
            ) : detailQuery.isError && !detailQuery.currentData ? (
              <div
                role="alert"
                className="flex min-h-48 flex-col items-center justify-center px-6 text-center text-sm text-red-700"
              >
                <p>
                  {getApiErrorMessage(
                    detailQuery.error,
                    "Ticket details could not be loaded.",
                  )}
                </p>

                <button
                  type="button"
                  onClick={() => void detailQuery.refetch()}
                  className="mt-3 font-semibold text-[#3155ff] hover:underline"
                >
                  Retry
                </button>
              </div>
            ) : selectedTicket ? (
              <TicketDetails
                key={selectedTicket.id}
                ticket={selectedTicket}
                attachments={attachments}
                attachmentTicketId={attachmentTicketId}
                onComment={async (body, isInternal) => {
                  await addComment({
                    id: selectedTicket.serverId ?? selectedTicket.id,
                    body,
                    isInternal,
                  }).unwrap();
                }}
                onStatusChange={async (status, resolutionNote) => {
                  if (toApiStatus(selectedTicket.status) === status) return
                  await changeStatus({
                    id: selectedTicket.serverId ?? selectedTicket.id,
                    body: {
                      to: status,
                      ...(resolutionNote ? { resolutionNote } : {}),
                    },
                  }).unwrap();
                }}
                onAssign={async (assigneeId, suggestedPriority) => {
                  if (!assigneeId) {
                    throw new Error("Please select an assignee.");
                  }

                  await assignTicket({
                    id: selectedTicket.serverId ?? selectedTicket.id,
                    assigneeId,
                    ...(suggestedPriority ? { suggestedPriority } : {}),
                  }).unwrap();
                }}
                isSaving={isSaving}
                error={errorMessage}
              />
            ) : (
              <div className="flex min-h-48 items-center justify-center px-6 text-center text-sm text-slate-500">
                Ticket details are unavailable.
              </div>
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </main>
  );
}

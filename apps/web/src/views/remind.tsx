// A task's reminders in its detail (docs/ui/dialogs.md): all by its due time, the row saying them,
// its menu ticking them, and the dialog adding one not on it; and the rows choosing a reminder, which
// the settings of default reminders use too.

import { Bell } from "../ui/icons";
import { type ReactNode, useState } from "react";
import type { Remind } from "../api/types/Remind";
import type { RemindBefore } from "../api/types/RemindBefore";
import type { RemindOn } from "../api/types/RemindOn";
import {
  DAY_REMINDERS,
  MAX_REMIND,
  MAX_REMINDERS,
  MAX_REMIND_DAYS,
  REMINDERS,
  REMIND_UNITS,
  type RemindUnit,
  inOrder,
  remindLabel,
  remindersLabel,
} from "../domain/dates";
import type { TaskFields } from "../domain/apply";
import { type Timing, reminderLabels } from "../domain/reminders";
import { MultiSelect, Seg, Select, Stepper } from "../ui/controls";
import { Modal, useFeedback } from "../ui/feedback";
import { Controls, TimeRow } from "./day-time";
import { tr } from "../i18n";

/** The units of a reminder `n` of them ahead. */
const aheadUnits = (n: number) => (["minute", "hour", "day"] as const).map((u): [RemindUnit, string] => [u, REMIND_UNITS[u].name(n)]);
const remindKey = (r: Remind) => ("before" in r ? `${r.before}` : `${r.days} ${r.time}`);
const without = <T extends { reminders?: Remind[] }>({ reminders: _, ...rest }: T) => rest;
const listed = (reminders: Remind[]) => (reminders.length ? { reminders } : {});

/** A task's reminders, all set by its due time, ticked in their menu and saved at once by `update`:
 * a row, or the chip of them in the details, whose menu `chip.open` holds (`MultiSelect`); without any,
 * the chip shows only while that is open. */
export function Reminders({ task: t, now, update, text, chip }: { task: Timing; now: Date; update(fields: TaskFields): void; text?: string; chip?: { open: boolean; onOpenChange(open: boolean): void } }) {
  const { snack } = useFeedback();
  const [adding, setAdding] = useState(false);
  const timing = t.due_after ?? t.due;
  const have: Remind[] = timing?.reminders ?? [];
  // Those by a due date that the menu offers, with those it has, from the time back.
  const offered = (time: string | undefined, its: Remind[]) => inOrder([...(time ? REMINDERS.map((before) => ({ before })) : DAY_REMINDERS), ...its], time).reverse();
  const options = (timing ? offered(timing.time, have) : []).map((r) => ({ value: remindKey(r), text: remindLabel(r), r }));
  const save = (to: Remind[]) => {
    if (to.length > MAX_REMINDERS) return snack(tr("提醒最多 {{MAX_REMINDERS}} 个", { MAX_REMINDERS }));
    if (JSON.stringify(to) === JSON.stringify(have)) return;
    const fields: TaskFields = t.due_after
      ? { due_after: { ...without(t.due_after), ...listed(to) } }
      : t.due
        ? { due: { ...without(t.due), ...listed(to) } }
        : {};
    if (Object.keys(fields).length) update(fields);
  };
  const pick = (values: string[]) => save(options.filter((o) => values.includes(o.value)).map((o) => o.r));
  const add = (r: Remind) => save(inOrder([...have, r], timing?.time));
  const value = have.map(remindKey);
  return (
    <>
      {/* A chip only with some, or while its menu is open; the dialog adding one stays when it closes. */}
      {(!chip || chip.open || value.length > 0) && (
        <MultiSelect
          label={tr("提醒")}
          chip={chip && { icon: Bell, ...chip }}
          text={text ?? remindersLabel(reminderLabels(t, now))}
          groups={timing ? [{ label: tr("截止"), options }] : []}
          value={value}
          onChange={pick}
          none={tr("不提醒")}
          more={[tr("自定义…"), () => setAdding(true)]}
        />
      )}
      {adding && (
        <CustomReminder timed={!!timing?.time} onAdd={add} onClose={() => setAdding(false)} />
      )}
    </>
  );
}

/** “自定义提醒”: one reminder by the due time, ahead of it or on one of the days before it. */
function CustomReminder({ timed, onAdd, onClose }: { timed: boolean; onAdd(r: Remind): void; onClose(): void }) {
  const [byDay, setByDay] = useState(false);
  const [beforeRows, before] = useRemindBefore();
  const [onDayRows, onDay] = useRemindOn();
  const ahead = timed && !byDay;
  return (
    <Modal
      title={tr("自定义提醒")}
      onClose={onClose}
      footer={
        <>
          <button className="text-btn" onClick={onClose}>
            {tr("取消")}
          </button>
          <button className="filled-btn" onClick={() => (onAdd(ahead ? before : onDay), onClose())}>
            {tr("添加")}
          </button>
        </>
      }
    >
      {timed && (
        <div className="due-mode">
          <Seg<"ahead" | "day">
            label={tr("提醒方式")}
            items={[
              ["ahead", tr("提前多久")],
              ["day", tr("按日子")],
            ]}
            value={byDay ? "day" : "ahead"}
            onChange={(k) => setByDay(k === "day")}
          />
        </div>
      )}
      <div className="group settings">{ahead ? beforeRows : onDayRows}</div>
    </Modal>
  );
}

/** The rows choosing a reminder so far ahead of the time, and that reminder. */
export function useRemindBefore(): [ReactNode, RemindBefore] {
  const [ahead, setAhead] = useState<[number, RemindUnit]>([10, "minute"]);
  const rows = (
    <Controls name={tr("提前")}>
      <Stepper label={tr("提前多少")} min={1} value={ahead[0]} max={MAX_REMIND / REMIND_UNITS[ahead[1]].minutes} onChange={(n) => setAhead([n, ahead[1]])} />
      <Select<RemindUnit>
        label={tr("提前的单位")}
        look="text"
        items={aheadUnits(ahead[0])}
        value={ahead[1]}
        onChange={(u) => setAhead([Math.min(ahead[0], MAX_REMIND / REMIND_UNITS[u].minutes), u])}
      />
    </Controls>
  );
  return [rows, { before: ahead[0] * REMIND_UNITS[ahead[1]].minutes }];
}

/** The rows choosing a reminder on the day, or days before it, at a time, and that reminder. */
export function useRemindOn(): [ReactNode, RemindOn] {
  const [onDay, setOnDay] = useState<[number, string]>([1, "09:00"]);
  const rows = (
    <>
      <Controls name={tr("提前几天")}>
        <Stepper label={tr("提前几天")} min={0} value={onDay[0]} max={MAX_REMIND_DAYS} onChange={(n) => setOnDay([n, onDay[1]])} />
      </Controls>
      <TimeRow label={tr("时间")} value={onDay[1]} onChange={(t) => setOnDay([onDay[0], t])} />
    </>
  );
  return [rows, { days: onDay[0], time: onDay[1] }];
}

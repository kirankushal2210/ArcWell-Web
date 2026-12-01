"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { CoachPackage, CoachPage, ExtraQuestionKey } from "@/lib/data";
import { EXTRA_QUESTIONS, LINK_SOURCES, SECTION_LABELS, coachPageLink, linesToList, moveSection } from "@/lib/domain";
import { CoachPageView } from "./CoachPage";
import { Button, Card, Field, Pills, SectionTitle, buttonClass, inputClass } from "./ui";
import { Icon } from "./icons";

type Width = "phone" | "laptop";

/**
 * Settings → Coach page: edit the public page section by section with a live preview at phone
 * and laptop width, and copy one link per place the coach posts it.
 */
export function CoachPageEditor({ initial, coachName }: { initial: CoachPage; coachName: string }) {
  const [page, setPage] = useState(initial);
  const [width, setWidth] = useState<Width>("phone");
  const [saved, setSaved] = useState(false);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => setOrigin(window.location.origin), []);

  const edit = (patch: Partial<CoachPage>) => {
    setPage((p) => ({ ...p, ...patch }));
    setSaved(false);
  };
  const setPackage = (i: number, patch: Partial<CoachPackage>) => edit({ packages: page.packages.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const setQuestion = (key: ExtraQuestionKey, patch: { on?: boolean; required?: boolean }) =>
    edit({ questions: page.questions.map((q) => (q.key === key ? { ...q, ...patch, required: patch.on === false ? false : (patch.required ?? q.required) } : q)) });

  const copy = async (key: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    } catch {
      setCopied(null);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        <Card className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-md font-semibold">{page.published ? "Your page is live" : "Your page is hidden"}</p>
            <p className="text-sm text-muted">
              {page.published ? "Anyone with the link can read it and apply." : "The link shows that you aren't taking new clients."}
            </p>
          </div>
          <label className="flex items-center gap-2 text-base font-medium">
            <input type="checkbox" checked={page.published} onChange={(e) => edit({ published: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
            Taking new clients
          </label>
          <Link href={`/c/${page.handle}`} target="_blank" className={buttonClass("secondary")}>
            Open page
          </Link>
        </Card>

        <div>
          <SectionTitle>Links to share</SectionTitle>
          <Card>
            <p className="mb-3 text-sm text-muted">Use a different link in each place, so every application shows where it came from.</p>
            <ul className="divide-y divide-line">
              {[{ key: "", label: "Plain link" }, ...LINK_SOURCES].map((s) => {
                const url = coachPageLink(origin, page.handle, s.key || undefined);
                return (
                  <li key={s.key || "plain"} className="flex flex-wrap items-center gap-3 py-2">
                    <span className="w-32 shrink-0 text-base font-medium">{s.label}</span>
                    <span className="tnum min-w-0 flex-1 truncate font-mono text-sm text-muted">{url.replace(/^https?:\/\//, "")}</span>
                    <Button variant="secondary" className="py-1" onClick={() => copy(s.key || "plain", url)} aria-label={`Copy the ${s.label.toLowerCase()} link`}>
                      {copied === (s.key || "plain") ? (
                        <>
                          <Icon name="check" size={13} /> Copied
                        </>
                      ) : (
                        "Copy"
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>

        <div>
          <SectionTitle>Top of the page</SectionTitle>
          <Card className="space-y-4">
            <Field id="cp-headline" label="Headline">
              <input id="cp-headline" value={page.headline} onChange={(e) => edit({ headline: e.target.value })} className={`${inputClass} h-10`} />
            </Field>
            <Field id="cp-promise" label="What you promise" hint="One or two sentences under the headline.">
              <textarea id="cp-promise" value={page.promise} onChange={(e) => edit({ promise: e.target.value })} rows={2} className={`${inputClass} resize-y py-2.5 leading-6`} aria-describedby="cp-promise-hint" />
            </Field>
            <Field id="cp-focus" label="Coaching focus" hint="One per line. Shown as tags.">
              <ListArea id="cp-focus" value={page.focus} onChange={(focus) => edit({ focus })} />
            </Field>
          </Card>
        </div>

        <div>
          <SectionTitle>Sections</SectionTitle>
          <Card>
            <p className="mb-3 text-sm text-muted">Show, hide and reorder. The application form is always last.</p>
            <ul className="divide-y divide-line">
              {page.sections.map((s, i) => (
                <li key={s.key} className="flex items-center gap-3 py-2">
                  <label className="flex flex-1 items-center gap-2.5 text-base">
                    <input type="checkbox" checked={s.shown} onChange={(e) => edit({ sections: page.sections.map((x) => (x.key === s.key ? { ...x, shown: e.target.checked } : x)) })} className="h-4 w-4 accent-[var(--brand)]" />
                    <span className={s.shown ? "" : "text-muted"}>{SECTION_LABELS[s.key]}</span>
                  </label>
                  <button type="button" onClick={() => { setPage((p) => moveSection(p, s.key, -1)); setSaved(false); }} disabled={i === 0} aria-label={`Move ${SECTION_LABELS[s.key]} up`} className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink disabled:opacity-30">
                    <Icon name="arrowUp" size={15} />
                  </button>
                  <button type="button" onClick={() => { setPage((p) => moveSection(p, s.key, 1)); setSaved(false); }} disabled={i === page.sections.length - 1} aria-label={`Move ${SECTION_LABELS[s.key]} down`} className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-surface hover:text-ink disabled:opacity-30">
                    <Icon name="arrowDown" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div>
          <SectionTitle>About you</SectionTitle>
          <Card className="space-y-4">
            <Field id="cp-bio" label="Bio">
              <textarea id="cp-bio" value={page.bio} onChange={(e) => edit({ bio: e.target.value })} rows={4} className={`${inputClass} resize-y py-2.5 leading-6`} />
            </Field>
            <Field id="cp-quals" label="Qualifications" hint="One per line.">
              <ListArea id="cp-quals" value={page.qualifications} onChange={(qualifications) => edit({ qualifications })} />
            </Field>
          </Card>
        </div>

        <div>
          <SectionTitle right={<button type="button" onClick={() => edit({ packages: [...page.packages, { name: "New package", weeks: 12, priceInr: 0, includes: [] }] })} className="font-medium text-brandInk hover:underline">Add package</button>}>
            Packages
          </SectionTitle>
          <div className="space-y-3">
            {page.packages.length === 0 ? <p className="text-base text-muted">No packages. The section stays hidden until you add one.</p> : null}
            {page.packages.map((p, i) => (
              <Card key={i} className="space-y-3">
                <div className="grid grid-cols-[minmax(0,1fr)_90px_120px] gap-3">
                  <Field id={`pk-name-${i}`} label="Name">
                    <input id={`pk-name-${i}`} value={p.name} onChange={(e) => setPackage(i, { name: e.target.value })} className={`${inputClass} h-10`} />
                  </Field>
                  <Field id={`pk-weeks-${i}`} label="Weeks">
                    <input id={`pk-weeks-${i}`} inputMode="numeric" value={String(p.weeks)} onChange={(e) => setPackage(i, { weeks: Number(e.target.value.replace(/\D/g, "")) || 0 })} className={`${inputClass} tnum h-10 font-mono`} />
                  </Field>
                  <Field id={`pk-price-${i}`} label="Price (₹)">
                    <input id={`pk-price-${i}`} inputMode="numeric" value={String(p.priceInr)} onChange={(e) => setPackage(i, { priceInr: Number(e.target.value.replace(/\D/g, "")) || 0 })} className={`${inputClass} tnum h-10 font-mono`} />
                  </Field>
                </div>
                <Field id={`pk-inc-${i}`} label="What's included" hint="One per line.">
                  <ListArea id={`pk-inc-${i}`} value={p.includes} onChange={(includes) => setPackage(i, { includes })} />
                </Field>
                <Button variant="quiet" className="py-1" onClick={() => edit({ packages: page.packages.filter((_, k) => k !== i) })}>
                  Remove {p.name || "package"}
                </Button>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <SectionTitle right={<button type="button" onClick={() => edit({ faq: [...page.faq, { q: "", a: "" }] })} className="font-medium text-brandInk hover:underline">Add question</button>}>
            Questions and answers
          </SectionTitle>
          <div className="space-y-3">
            {page.faq.map((f, i) => (
              <Card key={i} className="space-y-3">
                <Field id={`fq-q-${i}`} label="Question">
                  <input id={`fq-q-${i}`} value={f.q} onChange={(e) => edit({ faq: page.faq.map((x, k) => (k === i ? { ...x, q: e.target.value } : x)) })} className={`${inputClass} h-10`} />
                </Field>
                <Field id={`fq-a-${i}`} label="Answer">
                  <textarea id={`fq-a-${i}`} value={f.a} onChange={(e) => edit({ faq: page.faq.map((x, k) => (k === i ? { ...x, a: e.target.value } : x)) })} rows={2} className={`${inputClass} resize-y py-2.5 leading-6`} />
                </Field>
                <Button variant="quiet" className="py-1" onClick={() => edit({ faq: page.faq.filter((_, k) => k !== i) })}>
                  Remove question
                </Button>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <SectionTitle>Application questions</SectionTitle>
          <Card>
            <p className="mb-3 text-sm text-muted">Name, WhatsApp number, email, age, city and goal are always asked. Add the ones you need to judge fit.</p>
            <ul className="divide-y divide-line">
              {page.questions.map((q) => (
                <li key={q.key} className="flex flex-wrap items-center gap-3 py-2">
                  <label className="flex flex-1 items-center gap-2.5 text-base">
                    <input type="checkbox" checked={q.on} onChange={(e) => setQuestion(q.key, { on: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" />
                    <span className={q.on ? "" : "text-muted"}>{EXTRA_QUESTIONS[q.key].label}</span>
                  </label>
                  <label className={`flex items-center gap-2 text-sm ${q.on ? "text-ink" : "text-faint"}`}>
                    <input type="checkbox" checked={q.required} disabled={!q.on} onChange={(e) => setQuestion(q.key, { required: e.target.checked })} className="h-4 w-4 accent-[var(--brand)]" aria-label={`${EXTRA_QUESTIONS[q.key].label} is required`} />
                    Required
                  </label>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-line pt-4">
              <Field id="cp-reply" label="You reply">
                <select id="cp-reply" value={page.replyWithin} onChange={(e) => edit({ replyWithin: e.target.value })} className={`${inputClass} h-10`}>
                  {["within a few hours", "within a day", "within two days"].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => setSaved(true)}>Save coach page</Button>
          <Button variant="secondary" onClick={() => { setPage(initial); setSaved(false); }}>
            Undo all changes
          </Button>
          {saved ? (
            <p role="status" className="flex items-center gap-2 text-sm text-success">
              <Icon name="check" size={14} /> Saved here. Your public page updates once the backend is connected.
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <SectionTitle right={<Pills<Width> value={width} onChange={setWidth} label="Preview width" options={[{ key: "phone", label: "Phone" }, { key: "laptop", label: "Laptop" }]} />}>Preview</SectionTitle>
        <div className="sticky top-4">
          <div
            className={`mx-auto max-h-[calc(100vh-180px)] overflow-y-auto rounded-xl border border-line shadow-sm ${width === "phone" ? "w-[390px] max-w-full" : "w-full"}`}
            aria-label={`Preview of your coach page at ${width} width`}
            role="region"
          >
            {page.published ? <CoachPageView page={page} coachName={coachName} preview /> : <p className="bg-bg p-8 text-center text-base text-muted">Hidden: the link shows that you aren&apos;t taking new clients.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A one-item-per-line box. It keeps the text as typed (blank lines included, so Enter starts a
 * new line) and reports the cleaned list; it resyncs when the list changes from outside.
 */
function ListArea({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  useEffect(() => {
    if (linesToList(text).join("\n") !== value.join("\n")) setText(value.join("\n"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <textarea
      id={id}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(linesToList(e.target.value));
      }}
      rows={3}
      aria-describedby={`${id}-hint`}
      className={`${inputClass} resize-y py-2.5 leading-6`}
    />
  );
}

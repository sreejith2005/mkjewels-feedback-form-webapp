"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import logo from "../../../public/brand/mk-logo-full-gold.png";
import { dict, format, LANG_COOKIE, type Lang } from "@/lib/i18n";
import { type Answers, type QuestionId, type ChoiceQuestionId, segmentOf } from "@/lib/questionnaire/definition";
import { applyAnswer, nextQuestion, progressFor, pruneAnswers, questionPath } from "@/lib/questionnaire/engine";
import { nextSeq, sendScore, sendSubmission, type ClientStatus, type Identity } from "@/lib/customer/api";
import { clearAllDone, clearDraft, draftKey, loadDone, loadDraft, saveDone, saveDraft } from "@/lib/customer/draft";
import { firstNameOf } from "@/lib/feedback/customer";
import type { Customer } from "@/lib/feedback/types";
import { ChoiceList, CourtesyScale, NpsScale, RemarksStep } from "./controls";
import { LanguageMenu, ProgressBar } from "./chrome";
import { Completion, StatusPanel, Submitting, type CustomerConfig } from "./outcomes";
import s from "./classic.module.css";

interface Props {
  /** Details from the link (?name=&phone=&exec=&store=), already cleaned. */
  customer: Customer;
  /** Reference from the link (?t=), if any. */
  refId: string | null;
  /** ?reset=1 clears the "already done" memory on this device (as in the original). */
  reset: boolean;
  config: CustomerConfig;
  initialLang: Lang;
}

type Phase =
  | { kind: "questions" }
  | { kind: "submitting" }
  | { kind: "done"; score: number; callback: boolean }
  | { kind: "already" }
  | { kind: "submitFailed"; reason: "offline" | "unavailable" | "failed" };

const SELECT_FEEDBACK_MS = 260; // the original advanced ~380 ms after a tap

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function newSubmissionId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // RFC 4122 v4 fallback for very old WebViews
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export default function FeedbackApp({ customer, refId, reset, config, initialLang }: Props) {
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = dict(lang);

  const initialPhase: Phase = { kind: "questions" };

  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [answers, setAnswers] = useState<Answers>({});
  const [current, setCurrent] = useState<QuestionId>("nps");
  const [history, setHistory] = useState<QuestionId[]>([]);
  const [direction, setDirection] = useState<"fwd" | "back">("fwd");
  const [leaving, setLeaving] = useState(false);
  const [restored, setRestored] = useState(false);

  const seqRef = useRef<number>(0);
  const submissionIdRef = useRef<string | null>(null);
  const lockRef = useRef(false); // blocks double taps and taps during a transition
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const movedRef = useRef(false);
  const headingId = useId();

  const key = useMemo(() => draftKey(refId), [refId]);
  const identity = useCallback((): Identity => {
    if (!submissionIdRef.current) submissionIdRef.current = newSubmissionId();
    return { submissionId: submissionIdRef.current, ...(refId ? { ref: refId } : {}), customer };
  }, [refId, customer]);

  /* ---- mount: "already done" memory (original behaviour), then restore any unfinished draft */
  useEffect(() => {
    if (reset) clearAllDone();
    const done = reset ? null : loadDone(refId);
    if (done !== null && Number.isInteger(done) && done >= 0 && done <= 10) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage after hydration
      setPhase({ kind: "done", score: done, callback: false });
      setRestored(true);
      return;
    }
    const d = loadDraft(key);
    if (d) {
      const path = questionPath(d.answers);
      setAnswers(d.answers);
      setCurrent(path.includes(d.current) ? d.current : "nps");
      setHistory(d.history.filter((h) => path.includes(h)));
      seqRef.current = Math.max(seqRef.current, d.seq);
      if (d.submissionId) submissionIdRef.current = d.submissionId;
    }
    setRestored(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- keep the draft current */
  useEffect(() => {
    if (!restored || phase.kind !== "questions") return;
    if (answers.nps === undefined && !history.length) return;
    saveDraft(key, { answers, current, history, seq: seqRef.current, submissionId: submissionIdRef.current ?? undefined });
  }, [answers, current, history, phase.kind, key, restored]);

  /* ---- language: preserve everything, translate in place */
  const changeLang = (l: Lang) => {
    setLang(l);
    document.documentElement.lang = dict(l).meta.htmlLang;
    document.cookie = `${LANG_COOKIE}=${l}; Max-Age=31536000; Path=/; SameSite=Lax`;
  };
  useEffect(() => {
    document.title = t.brand.pageTitle;
  }, [t]);

  /* ---- after each question change: focus the question for screen readers, keep it in view */
  useEffect(() => {
    if (!movedRef.current) return;
    const h = headingRef.current;
    if (!h) return;
    h.focus({ preventScroll: true });
    const top = stageRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.6) {
      stageRef.current?.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [current]);

  const transitionTo = useCallback((nextQ: QuestionId, dir: "fwd" | "back") => {
    const swap = () => {
      movedRef.current = true;
      setDirection(dir);
      setCurrent(nextQ);
      setLeaving(false);
      lockRef.current = false;
    };
    if (prefersReducedMotion()) return swap();
    setLeaving(true);
    window.setTimeout(swap, 120);
  }, []);

  /* ---- immediate score capture */
  const handleScoreStatus = (st: ClientStatus) => {
    if (st === "already_submitted") setPhase({ kind: "already" });
    // saved / stale: fine. offline / unavailable: the final submission carries the score anyway.
  };

  const pick = (qid: QuestionId, value: string | number) => {
    if (lockRef.current || phase.kind !== "questions" || qid !== current) return;
    lockRef.current = true;
    const next = applyAnswer(answers, qid as keyof Answers, value as never);
    setAnswers(next);
    if (qid === "nps" && answers.nps !== value) {
      seqRef.current = nextSeq(seqRef.current);
      void sendScore(identity(), value as number, seqRef.current, lang).then(handleScoreStatus);
    }
    const n = nextQuestion(next, qid);
    window.setTimeout(() => {
      if (!n) {
        lockRef.current = false;
        return;
      }
      setHistory((h) => [...h, qid]);
      transitionTo(n, "fwd");
    }, prefersReducedMotion() ? 60 : SELECT_FEEDBACK_MS);
  };

  /** Continue without changing an existing answer (after Back, or a resumed score). */
  const proceed = () => {
    if (lockRef.current) return;
    const n = nextQuestion(answers, current);
    if (!n) return;
    lockRef.current = true;
    setHistory((h) => [...h, current]);
    transitionTo(n, "fwd");
  };

  const back = () => {
    if (lockRef.current || !history.length) return;
    lockRef.current = true;
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    transitionTo(prev, "back");
  };

  /* ---- final submission */
  const submit = useCallback(
    async (finalAnswers: Answers) => {
      const clean = pruneAnswers(finalAnswers);
      setPhase({ kind: "submitting" });
      seqRef.current = nextSeq(seqRef.current);
      const st = await sendSubmission(identity(), clean, seqRef.current, lang);
      if (st === "completed") {
        clearDraft(key);
        saveDone(refId, clean.nps!);
        setPhase({ kind: "done", score: clean.nps!, callback: clean.callback === "yes" });
      } else if (st === "already_submitted") {
        clearDraft(key);
        setPhase({ kind: "already" });
      } else if (st === "offline") setPhase({ kind: "submitFailed", reason: "offline" });
      else if (st === "unavailable" || st === "rate_limited") setPhase({ kind: "submitFailed", reason: "unavailable" });
      else setPhase({ kind: "submitFailed", reason: "failed" });
    },
    [identity, key, lang, refId],
  );

  // Retry automatically when the connection comes back.
  useEffect(() => {
    if (phase.kind !== "submitFailed" || phase.reason !== "offline") return;
    const onOnline = () => void submit(answers);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [phase, submit, answers]);

  /* ---------------------------------------------------------------- render */

  const seg = segmentOf(answers.nps);
  const progress = progressFor(answers, current);
  const firstName = firstNameOf(customer.name);

  const questionText = (id: QuestionId): string => {
    if (id === "note") return seg === "detractor" ? t.questions.noteDetractor : seg === "passive" ? t.questions.notePassive : t.questions.notePromoter;
    return t.questions[id];
  };

  const answered = current !== "note" && answers[current as keyof Answers] !== undefined;

  const renderQuestion = () => {
    const busy = leaving;
    const common = { t, labelledBy: headingId, disabled: busy };
    return (
      <div className={s.slide} data-dir={direction} data-leaving={leaving || undefined} key={current}>
        <h2 className={s.q} id={headingId} tabIndex={-1} ref={headingRef}>
          <span className={s.n}>{progress.position}.</span>
          {questionText(current)}
        </h2>
        {current === "occasion" && <p className={s.hint}>{t.questions.occasionHint}</p>}
        {current === "note" && <p className={s.hint}>{t.questions.noteHint}</p>}
        {current === "nps" && <NpsScale {...common} value={answers.nps} onPick={(v) => pick("nps", v)} />}
        {current === "courtesy" && <CourtesyScale {...common} value={answers.courtesy} onPick={(v) => pick("courtesy", v)} />}
        {current !== "nps" && current !== "courtesy" && current !== "note" && (
          <ChoiceList {...common} q={current as ChoiceQuestionId} value={answers[current as ChoiceQuestionId]} onPick={(v) => pick(current, v)} />
        )}
        {current === "note" && (
          <RemarksStep
            t={t}
            labelledBy={headingId}
            value={answers.note ?? ""}
            onChange={(v) => setAnswers((a) => applyAnswer(a, "note", v))}
            showConsent={seg === "promoter"}
            consent={answers.consent === true}
            onConsent={(v) => setAnswers((a) => applyAnswer(a, "consent", v || undefined))}
            onSubmit={() => void submit(answers)}
            onSkip={() => void submit({ ...answers, note: undefined, consent: undefined })}
            busy={busy}
          />
        )}
        {answered && (
          <button type="button" className={s.link} onClick={proceed} disabled={busy}>
            {t.actions.continue} →
          </button>
        )}
      </div>
    );
  };

  const inQuestions = phase.kind === "questions";
  let body: React.ReactNode;
  switch (phase.kind) {
    case "questions":
      body = (
        <>
          <ProgressBar progress={progress} canGoBack={history.length > 0} onBack={back} t={t} />
          <div className={s.card} ref={stageRef}>
            {renderQuestion()}
          </div>
        </>
      );
      break;
    case "submitting":
      body = (
        <div className={s.card}>
          <Submitting t={t} />
        </div>
      );
      break;
    case "done":
      body = <Completion score={phase.score} segment={segmentOf(phase.score)!} callback={phase.callback} firstName={firstName} config={config} t={t} />;
      break;
    case "already":
      body = <StatusPanel t={t} title={t.status.alreadyTitle} body={t.status.alreadyBody} />;
      break;
    case "submitFailed": {
      const [title, text] =
        phase.reason === "offline"
          ? [t.status.offlineTitle, t.status.offlineBody]
          : phase.reason === "unavailable"
            ? [t.status.unavailableTitle, t.status.unavailableBody]
            : [t.status.failedTitle, t.status.failedBody];
      body = <StatusPanel t={t} tone="error" title={title} body={text} action={{ label: t.actions.retry, onClick: () => void submit(answers) }} />;
      break;
    }
  }

  return (
    <div className={s.page} lang={t.meta.htmlLang}>
      <div className={s.topbar}>
        <span lang="en">{t.brand.tagline}</span>
        <LanguageMenu lang={lang} onChange={changeLang} t={t} />
      </div>
      <header className={s.header}>
        <div className={s.wordmark}>
          <Image src={logo} alt="MK Jewels" priority sizes="80px" className={s.logo} />
        </div>
        <p className={s.navstrip}>
          {t.brand.stripA} <span aria-hidden="true">✦</span> {t.brand.stripB}
        </p>
      </header>

      <main className={s.main} id="main">
        {inQuestions && (
          <>
            {firstName && <p className={s.hello}>{format(t.intro.greeting, { name: firstName })}</p>}
            <h1 className={s.title}>
              <span className={s.serif}>{t.intro.titleA}</span> <span className={s.script}>{t.intro.titleB}</span>
            </h1>
            <p className={s.sub}>{t.intro.subtitle}</p>
            {config.founderName && <p className={s.founder}>{format(t.intro.founder, { founder: config.founderName })}</p>}
          </>
        )}
        {body}
      </main>

      <footer className={s.footer}>
        <p>
          © {new Date().getFullYear()} {t.brand.footer.replace(/^MK Jewels/, "MK JEWELS")}
        </p>
      </footer>
    </div>
  );
}

// In-game landscape keyboard (user report 2026-12-18, third round:
// 输入框必须横向可打字）. The game stage is CSS-rotated 90° on a
// portrait phone, but the system keyboard always opens upright in
// portrait — it can never line up with the landscape game, and
// counter-rotating the input panel portrait (the previous fix) just
// forces the player to turn the phone back and forth. So text entry
// no longer uses native <input> at all: tapping a field opens this
// keyboard INSIDE the rotated stage, horizontal with the game, and
// no system keyboard ever appears. Chinese input is pinyin with a
// candidate bar (see pinyinData.ts); English, symbols and a numeric
// pad cover passwords and auction prices. A physical keyboard still
// works while the panel is open (letters feed the same pinyin
// composition, space picks the first candidate, Enter submits).

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PINYIN_CANDIDATES } from "./pinyinData";

export type GameKeyboardMode = "zh" | "en" | "num";

export interface GameFieldConfig {
  id: string;
  /** Shown in the keyboard preview bar, e.g. 世界频道消息. */
  label: string;
  value: string;
  placeholder?: string;
  maxLength?: number;
  mode?: GameKeyboardMode;
  password?: boolean;
  /** Per-character allowlist (e.g. username charset). */
  filter?: (ch: string) => boolean;
  submitLabel?: string;
  onChange: (value: string) => void;
  /** Runs on the submit key with the latest typed value (the stored
   *  config's closures may predate typing); the keyboard closes
   *  afterwards unless onSubmit opened another field
   *  (username -> password). */
  onSubmit?: (value: string) => void;
}

interface GameKeyboardContextValue {
  open: (cfg: GameFieldConfig) => void;
  close: () => void;
  activeId: string | null;
}

const GameKeyboardContext = createContext<GameKeyboardContextValue>({
  open: () => {},
  close: () => {},
  activeId: null,
});

export function useGameKeyboard(): GameKeyboardContextValue {
  return useContext(GameKeyboardContext);
}

const LETTER_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const SYMBOL_ROWS = ["1234567890", "-_@#%&*+=/\\", ".,?!:;'\"()"];
const ZH_PUNCT: Record<string, string> = {
  ",": "，",
  ".": "。",
  "?": "？",
  "!": "！",
  ":": "：",
  ";": "；",
};

// Longest pinyin syllable prefix of the composition that has
// candidates ("nihao" -> "ni" + 你…; picking a candidate consumes
// only that prefix, the rest stays composed). Syllables are at most
// 6 letters (zhuang/chuang/shuang).
function compositionCandidates(composition: string): {
  consumed: number;
  candidates: string[];
} {
  for (let len = Math.min(6, composition.length); len >= 1; len--) {
    const syllable = composition.slice(0, len);
    const chars = PINYIN_CANDIDATES[syllable];
    if (chars) return { consumed: len, candidates: [...chars] };
  }
  return { consumed: 0, candidates: [] };
}

export function GameKeyboardProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState<GameFieldConfig | null>(null);
  const [draft, setDraft] = useState("");
  const [composition, setComposition] = useState("");
  const [mode, setMode] = useState<GameKeyboardMode>("zh");
  const [symbols, setSymbols] = useState(false);
  const [shift, setShift] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const cfgRef = useRef<GameFieldConfig | null>(null);
  // Refs mirror draft/composition so key handlers (including the
  // backspace auto-repeat interval) never act on stale closures and
  // onChange is never called from inside a state updater.
  const draftRef = useRef("");
  const compositionRef = useRef("");
  const setDraftBoth = useCallback((next: string) => {
    draftRef.current = next;
    setDraft(next);
  }, []);
  const setCompositionBoth = useCallback((next: string) => {
    compositionRef.current = next;
    setComposition(next);
  }, []);

  const open = useCallback(
    (next: GameFieldConfig) => {
      cfgRef.current = next;
      setCfg(next);
      setDraftBoth(next.value);
      setCompositionBoth("");
      setMode(next.mode ?? "zh");
      setSymbols(false);
      setShift(false);
      setShowPassword(false);
    },
    [setDraftBoth, setCompositionBoth],
  );

  const close = useCallback(() => {
    cfgRef.current = null;
    setCfg(null);
    setCompositionBoth("");
  }, [setCompositionBoth]);

  const insertText = useCallback(
    (text: string) => {
      const current = cfgRef.current;
      if (!current) return;
      let next = draftRef.current;
      for (const ch of text) {
        if (current.filter && !current.filter(ch)) continue;
        if (current.maxLength !== undefined && next.length + ch.length > current.maxLength) {
          break;
        }
        next += ch;
      }
      if (next !== draftRef.current) {
        setDraftBoth(next);
        current.onChange(next);
      }
    },
    [setDraftBoth],
  );

  const backspace = useCallback(() => {
    if (compositionRef.current) {
      setCompositionBoth(compositionRef.current.slice(0, -1));
      return;
    }
    const current = cfgRef.current;
    if (!current) return;
    const chars = [...draftRef.current];
    chars.pop();
    const next = chars.join("");
    if (next !== draftRef.current) {
      setDraftBoth(next);
      current.onChange(next);
    }
  }, [setDraftBoth, setCompositionBoth]);

  const { consumed, candidates } = useMemo(
    () => compositionCandidates(composition),
    [composition],
  );

  const pickCandidate = useCallback(
    (ch: string) => {
      insertText(ch);
      setCompositionBoth(compositionRef.current.slice(consumed));
    },
    [consumed, insertText, setCompositionBoth],
  );

  // Commit any pending pinyin (first candidate, else the raw
  // letters). Returns true when there was something to commit.
  const commitComposition = useCallback((): boolean => {
    if (!composition) return false;
    const first = candidates[0];
    if (first) pickCandidate(first);
    else {
      insertText(composition);
      setCompositionBoth("");
    }
    return true;
  }, [composition, candidates, pickCandidate, insertText]);

  const submit = useCallback(() => {
    const current = cfgRef.current;
    if (!current) return;
    // First tap only commits pending pinyin, like a real IME.
    if (commitComposition()) return;
    current.onSubmit?.(draftRef.current);
    // Close unless onSubmit opened the next field (login flow).
    if (cfgRef.current?.id === current.id) close();
  }, [commitComposition, close]);

  const feedChar = useCallback(
    (ch: string) => {
      if (mode === "num") {
        if (/^[0-9]$/.test(ch)) insertText(ch);
        return;
      }
      if (mode === "zh" && !symbols) {
        if (/^[a-z]$/.test(ch)) {
          if (compositionRef.current.length < 18) setCompositionBoth(compositionRef.current + ch);
          return;
        }
        if (/^[A-Z]$/.test(ch)) {
          commitComposition();
          insertText(ch);
          return;
        }
        if (/^[1-9]$/.test(ch) && composition) {
          const pick = candidates[Number(ch) - 1];
          if (pick) {
            pickCandidate(pick);
            return;
          }
        }
        commitComposition();
        insertText(ZH_PUNCT[ch] ?? ch);
        return;
      }
      insertText(ch);
    },
    [mode, symbols, composition, candidates, pickCandidate, commitComposition, insertText, setCompositionBoth],
  );

  // Physical keyboard + paste while the panel is open (desktop).
  useEffect(() => {
    if (!cfg) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Backspace") {
        e.preventDefault();
        backspace();
      } else if (e.key === "Enter") {
        e.preventDefault();
        submit();
      } else if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === " ") {
        e.preventDefault();
        if (mode === "zh" && composition) commitComposition();
        else insertText(" ");
      } else if (e.key.length === 1) {
        e.preventDefault();
        feedChar(e.key);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text");
      if (text) {
        e.preventDefault();
        commitComposition();
        insertText(text.replace(/[\r\n]+/g, " "));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("paste", onPaste);
    };
  }, [cfg, backspace, submit, close, mode, composition, commitComposition, insertText, feedChar]);

  const contextValue = useMemo<GameKeyboardContextValue>(
    () => ({ open, close, activeId: cfg?.id ?? null }),
    [open, close, cfg],
  );

  const pressLetter = (letter: string) => {
    if (mode === "zh" && !symbols && !shift) {
      feedChar(letter);
    } else {
      commitComposition();
      insertText(shift ? letter.toUpperCase() : letter);
    }
  };

  return (
    <GameKeyboardContext.Provider value={contextValue}>
      {children}
      {cfg && (
        <div className="absolute inset-0 z-[90]" role="dialog" aria-label={`${cfg.label}横屏键盘`}>
          <button
            type="button"
            aria-label="收起键盘"
            onClick={close}
            className="absolute inset-0 h-full w-full bg-black/45"
          />
          <div
            className={
              mode === "num"
                ? "absolute inset-x-0 bottom-0 mx-auto flex w-[min(420px,96cqw)] flex-col gap-1.5 rounded-t-2xl border-[3px] border-b-0 border-[#241133] bg-[var(--surface)] p-2 pb-2.5 shadow-[0_-4px_0_#241133]"
                : "absolute inset-x-0 bottom-0 flex h-[min(70cqh,360px)] flex-col gap-1.5 rounded-t-2xl border-t-[3px] border-[#241133] bg-[var(--surface)] px-2 pb-2.5 pt-2 shadow-[0_-4px_0_#241133]"
            }
          >
            {/* Preview bar: what is being typed, always visible above
                the keys even though the panel behind is covered. */}
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="shrink-0 text-xs font-bold text-[var(--dim)]">{cfg.label}</span>
              <div
                aria-live="polite"
                aria-label={`${cfg.label}当前内容`}
                className="min-w-0 flex-1 truncate rounded-lg border-[3px] border-[#241133] bg-[var(--surface-2)] px-2.5 py-1.5 text-base font-bold text-white"
              >
                {draft || composition ? (
                  <>
                    {cfg.password && !showPassword ? "•".repeat([...draft].length) : draft}
                    {composition && (
                      <span className="text-[var(--accent-2)] underline decoration-2 underline-offset-4">
                        {composition}
                      </span>
                    )}
                    <span aria-hidden className="animate-pulse text-[var(--accent)]">
                      |
                    </span>
                  </>
                ) : (
                  <span className="font-normal text-[var(--dim)]">{cfg.placeholder ?? "点下面键盘打字"}</span>
                )}
              </div>
              {cfg.maxLength !== undefined && (
                <span className="shrink-0 text-[11px] text-[var(--dim)]">
                  {draft.length}/{cfg.maxLength}
                </span>
              )}
              {cfg.password && (
                <KeyButton
                  label={showPassword ? "隐藏密码" : "显示密码"}
                  className="shrink-0 px-2.5 text-xs"
                  onPress={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? "隐藏" : "显示"}
                </KeyButton>
              )}
              <KeyButton
                label="清空输入"
                className="shrink-0 px-2.5 text-xs"
                onPress={() => {
                  setCompositionBoth("");
                  setDraftBoth("");
                  cfg.onChange("");
                }}
              >
                清空
              </KeyButton>
              <KeyButton label="收起键盘" className="shrink-0 px-2.5 text-xs" onPress={close}>
                收起⌄
              </KeyButton>
            </div>

            {mode === "num" ? (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <KeyButton
                      key={d}
                      label={`数字 ${d}`}
                      className="py-2.5 text-lg"
                      onPress={() => insertText(d)}
                    >
                      {d}
                    </KeyButton>
                  ))}
                  <KeyButton label="清空数字" className="py-2.5 text-sm" onPress={() => {
                    setDraftBoth("");
                    cfg.onChange("");
                  }}>
                    清空
                  </KeyButton>
                  <KeyButton label="数字 0" className="py-2.5 text-lg" onPress={() => insertText("0")}>
                    0
                  </KeyButton>
                  <KeyButton label="删除一位" className="py-2.5 text-lg" onPress={backspace} repeat>
                    ⌫
                  </KeyButton>
                </div>
                <button
                  type="button"
                  aria-label={cfg.submitLabel ?? "完成"}
                  onClick={submit}
                  className="rounded-lg border-[3px] border-[#241133] bg-[var(--accent)] py-2.5 font-display text-base font-bold text-white shadow-[0_3px_0_#241133] transition active:translate-y-[2px] active:shadow-[0_1px_0_#241133]"
                >
                  {cfg.submitLabel ?? "完成"}
                </button>
              </>
            ) : (
              <>
                {/* Candidate bar (pinyin) / hint bar (english). */}
                <div className="flex h-11 shrink-0 items-center gap-1 overflow-x-auto rounded-lg bg-black/25 px-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {mode === "zh" && composition ? (
                    candidates.length > 0 ? (
                      <>
                        {candidates.slice(0, 60).map((ch, i) => (
                          <button
                            key={`${ch}-${i}`}
                            type="button"
                            aria-label={`候选字 ${ch}`}
                            onPointerDown={(e) => {
                              e.preventDefault();
                              pickCandidate(ch);
                            }}
                            onClick={(e) => e.preventDefault()}
                            className={`h-9 min-w-10 shrink-0 rounded-md px-1.5 text-lg font-bold transition active:bg-[var(--accent)] ${
                              i === 0 ? "bg-[var(--surface-2)] text-[var(--accent-2)]" : "text-white"
                            }`}
                          >
                            {ch}
                          </button>
                        ))}
                        <button
                          type="button"
                          aria-label={`直接输入拼音字母 ${composition}`}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            insertText(composition);
                            setCompositionBoth("");
                          }}
                          onClick={(e) => e.preventDefault()}
                          className="h-9 shrink-0 rounded-md px-2 text-sm text-[var(--dim)]"
                        >
                          {composition}
                        </button>
                      </>
                    ) : (
                      <span className="px-1 text-sm text-[var(--dim)]">
                        拼音「{composition}」还没有候选字，继续打完整拼音
                      </span>
                    )
                  ) : (
                    <span className="px-1 text-xs text-[var(--dim)]">
                      {mode === "zh"
                        ? "拼音打字：打拼音后点候选字，空格选第一个"
                        : "英文键盘：点「中」切回拼音"}
                    </span>
                  )}
                </div>

                {(symbols ? SYMBOL_ROWS : LETTER_ROWS).map((row, rowIdx) => (
                  <div
                    key={row}
                    className={`flex min-h-0 flex-1 gap-1.5 ${rowIdx === 1 && !symbols ? "px-[4.5%]" : ""}`}
                  >
                    {rowIdx === 2 && !symbols && (
                      <KeyButton
                        label={shift ? "取消大写" : "大写字母"}
                        ariaPressed={shift}
                        className={`flex-[1.5] text-base ${shift ? "!bg-[var(--accent-2)] !text-amber-950" : ""}`}
                        onPress={() => setShift((v) => !v)}
                      >
                        ⇧
                      </KeyButton>
                    )}
                    {[...row].map((ch) => (
                      <KeyButton
                        key={ch}
                        label={symbols ? `符号 ${ch}` : `按键 ${shift ? ch.toUpperCase() : ch}`}
                        className="flex-1 text-lg"
                        onPress={() =>
                          symbols
                            ? (commitComposition(), insertText(mode === "zh" ? (ZH_PUNCT[ch] ?? ch) : ch))
                            : pressLetter(ch)
                        }
                      >
                        {symbols ? ch : shift ? ch.toUpperCase() : ch}
                      </KeyButton>
                    ))}
                    {rowIdx === 2 && (
                      <KeyButton
                        label="删除一位"
                        className="flex-[1.5] text-lg"
                        onPress={backspace}
                        repeat
                      >
                        ⌫
                      </KeyButton>
                    )}
                  </div>
                ))}

                {/* Bottom row: language / symbols / space / punct / submit. */}
                <div className="flex min-h-0 flex-1 gap-1.5">
                  <KeyButton
                    label={mode === "zh" ? "切换到英文键盘" : "切换到拼音键盘"}
                    className="flex-[1.3] text-sm"
                    onPress={() => {
                      commitComposition();
                      setMode((m) => (m === "zh" ? "en" : "zh"));
                      setSymbols(false);
                    }}
                  >
                    {mode === "zh" ? "中/英" : "英/中"}
                  </KeyButton>
                  <KeyButton
                    label={symbols ? "切换到字母键盘" : "切换到数字符号键盘"}
                    className="flex-[1.3] text-sm"
                    onPress={() => setSymbols((v) => !v)}
                  >
                    {symbols ? "ABC" : "123"}
                  </KeyButton>
                  <KeyButton
                    label="空格"
                    className="flex-[4] text-sm text-[var(--dim)]"
                    onPress={() => {
                      if (mode === "zh" && composition) commitComposition();
                      else insertText(" ");
                    }}
                  >
                    空格
                  </KeyButton>
                  {mode === "zh" ? (
                    <>
                      <KeyButton label="标点 ，" className="flex-1 text-lg" onPress={() => (commitComposition(), insertText("，"))}>
                        ，
                      </KeyButton>
                      <KeyButton label="标点 。" className="flex-1 text-lg" onPress={() => (commitComposition(), insertText("。"))}>
                        。
                      </KeyButton>
                    </>
                  ) : (
                    <>
                      <KeyButton label="标点 ." className="flex-1 text-lg" onPress={() => insertText(".")}>
                        .
                      </KeyButton>
                      <KeyButton label="标点 ," className="flex-1 text-lg" onPress={() => insertText(",")}>
                        ,
                      </KeyButton>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={cfg.submitLabel ?? "完成"}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      submit();
                    }}
                    onClick={(e) => e.preventDefault()}
                    className="flex-[1.8] rounded-lg border-[3px] border-[#241133] bg-[var(--accent)] font-display text-base font-bold text-white shadow-[0_3px_0_#241133] transition active:translate-y-[2px] active:shadow-[0_1px_0_#241133]"
                  >
                    {cfg.submitLabel ?? "完成"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </GameKeyboardContext.Provider>
  );
}

// One key. Acts on pointerdown (fast, never steals focus, so no
// system keyboard can appear); click is only a fallback for
// keyboard/assistive activation and is ignored right after a
// pointer press to avoid double input. `repeat` keys (backspace)
// auto-repeat while held.
function KeyButton(props: {
  label: string;
  className?: string;
  ariaPressed?: boolean;
  repeat?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const lastPointerAt = useRef(0);
  const repeatTimers = useRef<{ delay: number; interval: number }>({ delay: 0, interval: 0 });
  const stopRepeat = () => {
    window.clearTimeout(repeatTimers.current.delay);
    window.clearInterval(repeatTimers.current.interval);
  };
  useEffect(() => stopRepeat, []);
  return (
    <button
      type="button"
      aria-label={props.label}
      aria-pressed={props.ariaPressed}
      className={`min-h-0 rounded-lg border-2 border-[#241133] bg-[var(--surface-2)] font-bold text-white shadow-[0_2px_0_#241133] transition active:translate-y-[1px] active:bg-[var(--accent)] active:shadow-[0_1px_0_#241133] ${props.className ?? ""}`}
      onPointerDown={(e) => {
        e.preventDefault();
        lastPointerAt.current = Date.now();
        props.onPress();
        if (props.repeat) {
          stopRepeat();
          repeatTimers.current.delay = window.setTimeout(() => {
            repeatTimers.current.interval = window.setInterval(props.onPress, 70);
          }, 420);
        }
      }}
      onPointerUp={stopRepeat}
      onPointerLeave={stopRepeat}
      onPointerCancel={stopRepeat}
      onClick={() => {
        if (Date.now() - lastPointerAt.current > 600) props.onPress();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {props.children}
    </button>
  );
}

// A text field that opens the in-game landscape keyboard instead of
// the system keyboard. Renders as a button showing the current
// value (masked for passwords) or the placeholder.
export function GameTextField(props: {
  config: GameFieldConfig;
  className?: string;
  placeholderClassName?: string;
}) {
  const keyboard = useGameKeyboard();
  const { config } = props;
  const active = keyboard.activeId === config.id;
  const shown = config.password ? "•".repeat([...config.value].length) : config.value;
  return (
    <button
      type="button"
      aria-label={config.label}
      aria-haspopup="dialog"
      aria-expanded={active}
      data-game-field={config.id}
      onClick={() => keyboard.open(config)}
      className={`flex items-center text-left ${props.className ?? ""} ${
        active ? "outline outline-2 outline-[var(--accent)]" : ""
      }`}
    >
      <span className={`min-w-0 flex-1 truncate ${shown ? "" : (props.placeholderClassName ?? "text-[var(--dim)]")}`}>
        {shown || config.placeholder || ""}
        {active && (
          <span aria-hidden className="animate-pulse text-[var(--accent)]">
            |
          </span>
        )}
      </span>
    </button>
  );
}

import { useEffect, useRef, useState } from "react";
import { BorderBeam } from "border-beam";
import { motion, useReducedMotion } from "motion/react";
import { Search, X } from "lucide-react";
import "./finder.css";

/** One sweep on keyboard/pointer entry. A steady outline carries focus even
 * with animation disabled. Only opt into the slash shortcut for a page search. */
export function Finder({
  value,
  onChange,
  label,
  placeholder,
  shortcut = false,
  limit = 120,
  compact,
  busy = false,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  compact?: string;
  shortcut?: boolean;
  limit?: number;
  busy?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null),
    [sweep, start] = useState(false);
  const reduce = useReducedMotion(),
    [small, resize] = useState(false);
  useEffect(() => {
    const target = input.current;
    if (!target || !compact || !window.ResizeObserver) return;
    const observer = new ResizeObserver(([entry]) =>
      resize(
        entry.contentRect.width <
          Math.max(195, parseFloat(getComputedStyle(target).fontSize) * 12.5),
      ),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [compact]);
  useEffect(() => {
    if (!sweep) return;
    const timer = window.setTimeout(() => start(false), 760);
    return () => window.clearTimeout(timer);
  }, [sweep]);
  useEffect(() => {
    if (!shortcut) return;
    const focus = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.key !== "/" ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing ||
        e.repeat
      )
        return;
      const origin = e.target;
      if (
        document.querySelector("[role=dialog], [role=alertdialog]") ||
        (origin instanceof Element &&
          origin.closest(
            "input,select,textarea,[contenteditable=true],[role=textbox]",
          ))
      )
        return;
      if (
        !input.current?.offsetWidth ||
        input.current.closest("[inert],[aria-hidden=true]")
      )
        return;
      e.preventDefault();
      input.current.focus();
    };
    document.addEventListener("keydown", focus);
    return () => document.removeEventListener("keydown", focus);
  }, [shortcut]);
  function clear() {
    onChange("");
    input.current?.focus();
  }
  return (
    <div className="if-finder" data-filled={!!value}>
      <BorderBeam
        className="if-finder-beam"
        size="sm"
        active={sweep && !reduce}
        borderRadius={15}
        staticColors
        strength={0.85}
        duration={0.76}
        theme="light"
        glowSize={0.55}
        colorVariant="gold"
      >
        <div className="if-finder-inner">
          <span className="if-finder-lens" aria-hidden>
            <Search size={18} strokeWidth={2.1} />
          </span>
          <input
            ref={input}
            value={value}
            type="search"
            aria-label={label}
            aria-keyshortcuts={shortcut ? "/" : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder={small && compact ? compact : placeholder}
            maxLength={limit}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              if (!reduce) start(true);
            }}
            onBlur={() => start(false)}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.stopPropagation();
                if (value) clear();
                else input.current?.blur();
              }
            }}
          />
          {value ? (
            <motion.button
              type="button"
              className="if-finder-reset"
              aria-label="Limpar busca"
              onPointerDown={(e) => e.preventDefault()}
              onClick={clear}
              initial={reduce ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.13 }}
            >
              <X size={16} />
            </motion.button>
          ) : (
            shortcut && <kbd aria-hidden>/</kbd>
          )}
          {busy && (
            <span className="if-finder-busy" role="status">
              Buscando…
            </span>
          )}
        </div>
      </BorderBeam>
    </div>
  );
}

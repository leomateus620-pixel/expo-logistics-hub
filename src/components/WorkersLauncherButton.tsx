import './workers-launcher.css';
export function WorkersLauncherButton({
  open,
  onOpen,
}: {
  open: boolean;
  onOpen: (origin: HTMLButtonElement) => void;
}) {
  return (
    <button
      type="button"
      data-workers-launcher
      aria-label="Abrir BOT FENASOJA"
      title="Bot Fenasoja (Ctrl/⌘ K)"
      aria-keyshortcuts="Control+k Meta+k"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={(event) => onOpen(event.currentTarget)}
      className="workers-launcher-button workers-launcher-button--docked"
    >
      <span className="workers-launcher-button__mascot" aria-hidden="true">
        <img src="/bot-fenasoja/mascot-open.webp" alt="" width={30} height={30} draggable={false} />
        <img
          className="workers-launcher-button__blink"
          src="/bot-fenasoja/mascot-blink.webp"
          alt=""
          width={30}
          height={30}
          draggable={false}
        />
      </span>
    </button>
  );
}

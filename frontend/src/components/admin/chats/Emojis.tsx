const EMOJIS = ['😊', '😀', '😂', '🥰', '😍', '😉', '🙌', '👏', '👍', '🙏', '👋', '💪', '❤️', '💕', '✨', '🎉', '🎂', '🎁', '📸', '📷', '🌟', '🔥', '🌸', '☀️', '📅', '⏰', '📍', '📞', '💳', '✅', '❌', '❓'];

export function Emojis({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <div role="group" aria-label="Elegir emoji" className="flex max-h-48 flex-wrap justify-center overflow-y-auto border-t border-zinc-800 bg-zinc-900 p-1">
      {EMOJIS.map((emoji) => (
        <button key={emoji} type="button" onClick={() => onPick(emoji)} className="h-11 w-11 rounded-lg text-xl hover:bg-zinc-800">{emoji}</button>
      ))}
    </div>
  );
}

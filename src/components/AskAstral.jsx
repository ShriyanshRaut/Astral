import { useEffect, useRef, useState } from "react";
import { resolvePreview, savedReply } from "../lib/planner/capture";
import { createPortal } from "react-dom";
import { ArrowUp, MessageCircle, X } from "lucide-react";
import { createAssistant } from "../lib/planner/assistant";
import { contextFor } from "../lib/planner/chat";
import { completionFor } from "../lib/planner/completion";

function ActionPlan({ plan, theme }) {
  return (
    <section aria-label="Action plan">
      <h3 className="text-base font-bold">{plan.budget}-minute plan</h3>
      <p className={`mt-1 text-xs ${theme.subtle}`}>{plan.reason}</p>
      <ol className="mt-3 space-y-3">
        {plan.blocks.map(block => (
          <li key={block.id} className="border-l-2 border-current/25 pl-3">
            <div className="flex flex-wrap items-baseline justify-between gap-1 font-semibold">
              <span>{block.title}</span>
              <span className="tabular-nums">{block.minutes} min</span>
            </div>
            <p className={`text-xs tabular-nums ${theme.subtle}`}>
              Min {block.start}–{block.end} · <span className="capitalize">{block.priority}</span> priority
              {block.due && " · Due " + block.due}
            </p>
            <p className="mt-1">{block.action}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AskAstral(props) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-3">
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${props.theme.button}`}>
        <MessageCircle size={15}/> Ask Astral
      </button>
      {open && createPortal(<Chat {...props} close={() => setOpen(false)}/>, document.body)}
    </div>
  );
}

const followUpPrompts = ["What next?", "Plan 30 minutes", "Show deadlines"];
const initialPrompts = ["Focus advice", "Plan my day", "Where should I start?", "Summarize my day"];

function Chat({store, reload, historyData,tasks, sort, date, now, goal, theme, synced, close}) {
  const dialog = useRef(null);
  const messages = useRef(null);
  const assistant = useRef(null);
  const [history,setHistory] = useState([]);
  const [input,setInput] = useState("");
  const field = useRef(null);
  const [suggesting,setSuggesting] = useState(false);
  const [pending,setPending] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    node.showModal();
    assistant.current = createAssistant();
    return () => {
      assistant.current.close();
      node.close();
    };
  }, []);
  useEffect(() => {
    const log = messages.current;
    log.scrollTop = !pending && log.lastElementChild?.offsetHeight > log.clientHeight
      ? log.lastElementChild.offsetTop - 12 : log.scrollHeight;
  }, [history,pending]);

  const context = {...contextFor(tasks, date, now, goal, sort), focusHistory:historyData};
  const last = history.at(-1);
  const confirmed = last?.pendingId && store.getState().tasks.some(task => task.id === last.pendingId);
  const preview = !confirmed && last?.draft;
  async function decide(action) {
    if (!preview || pending || (action === "add" && !synced)) return;
    setPending(true);
    const reply = action === "cancel" && last.failed
      ? {text:"Preview dismissed. Check Missions before adding again."}
      : await resolvePreview(preview, action, store);
    setHistory(items => [...items.slice(0,-1), reply]);
    setPending(false);
    field.current?.focus();
  }
  const tail = !preview && suggesting && !pending ? completionFor(input, context.open) : "";
  function updateSuggestion(el) {
    setSuggesting(el.selectionStart === el.value.length);
  }
  function acceptSuggestion() {
    setInput(input + tail);
    setSuggesting(false);
    field.current.focus();
  }
  function handleKey(event) {
    if (!tail || event.nativeEvent.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setSuggesting(false);
    } else if (event.key === "Tab" && event.currentTarget.selectionStart === input.length) {
      event.preventDefault();
      acceptSuggestion();
    }
  }
  async function ask(raw) {
    const question = raw.trim();
    if (!question || pending || preview) return;
    setPending(true);
    setInput("");
    setHistory(h => [...(confirmed ? [...h.slice(-38,-1), savedReply(last.draft)] : h.slice(-38)), {question}]);
    try {
      const reply = await assistant.current.ask(question, context, history);
      setHistory(h => [...h, reply]);
    } catch {
      setHistory(h => [...h, {text:"I couldn’t prepare that answer. Try asking for a summary."}]);
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="astral-chat-title" onCancel={close}
      className={`w-[30rem] max-w-[94vw] rounded-3xl border border-white/15 shadow-2xl backdrop:bg-black/60 ${theme.background}`}
      style={{backgroundColor:theme.isCustom ? "#171721" : theme.bg}}>
      <div className="flex flex-col h-[min(38rem,84vh)]">
        <header className="flex items-center gap-3 p-5 border-b border-white/10">
          <span className={`rounded-xl p-2 bg-gradient-to-br ${theme.accent} ${theme.accentText}`}><MessageCircle size={20}/></span>
          <div className="flex-1">
            <h2 id="astral-chat-title" className="font-bold text-lg">Ask Astral</h2>
            <p className={`text-xs ${theme.subtle}`}>{date} · {context.open.length} open · {context.summary.done} done{!synced && " · Last synced data"}</p>
          </div>
          <button type="button" onClick={close} aria-label="Close chat" className={`rounded-full p-2 ${theme.button}`}><X size={16}/></button>
        </header>
        <div role="log" aria-label="Conversation" ref={messages} className="relative flex-1 overflow-y-auto space-y-3 p-5 text-sm leading-relaxed">
          <p>{context.summary.recap || "Your day is clear."} {context.open.length > 0 && "How much time do you have?"}</p>
          {history.map(({question,text,source,plan,draft,failed},i) => (
            <div key={i} className={`w-fit max-w-[92%] rounded-2xl border p-3 whitespace-pre-wrap break-words ${question ? "ml-auto " + theme.activeCalendar + " " + theme.accentText : theme.card}`}>
              {draft ? (confirmed && i===history.length-1 ? savedReply(draft).text : (
                <section aria-label="Task preview">
                  <p className="font-semibold">{draft.text}</p>
                  <p className={`mt-1 text-xs ${theme.subtle}`}>{[draft.date, draft.dueTime, draft.priority+" priority", ...draft.tags.map(tag=>"#"+tag)].filter(Boolean).join(" · ")}</p>
                  {failed && <p role="alert" className="mt-2">{synced ? "Save not confirmed. Review before retrying." : "Save not confirmed. Reload missions to check."}</p>}
                  {!synced && !pending && <button type="button" className="mt-2 underline" onClick={reload}>Reload missions</button>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={!synced || pending} onClick={()=>decide("add")}
                      className={`rounded-xl px-4 py-2 font-semibold bg-gradient-to-r ${theme.accent} ${theme.accentText}`}>{pending ? "Saving…" : "Add"}</button>
                    <button type="button" disabled={pending} onClick={()=>decide("cancel")} className={`rounded-xl px-4 py-2 ${theme.button}`}>Cancel</button>
                  </div>
                </section>
              )) : plan ? <ActionPlan plan={plan} theme={theme}/> : question || text}
              {source && <div className={`mt-2 text-[11px] ${theme.subtle}`}>{source}</div>}
            </div>
          ))}
          {pending && !preview && <p role="status">Planning on this device…</p>}
        </div>
        <div className="p-4 space-y-3">
          {!preview && <>
          <div className="flex gap-2 flex-wrap">
            {tail ? <button id="astral-completion" type="button" onClick={acceptSuggestion}
              className={`flex items-center gap-2 max-w-full rounded-xl px-3 py-2 text-xs ${theme.button}`}>
              <kbd className="rounded border border-current/40 px-1">Tab</kbd>
              <span className="truncate">{input}<strong>{tail}</strong></span>
            </button> : (history.length ? followUpPrompts : initialPrompts).map(prompt => <button type="button" key={prompt} disabled={pending} onClick={() => ask(prompt)}
              className={`text-xs rounded-full px-3 py-2 ${theme.button}`}>{prompt}</button>)}
          </div>
          <form className="astral-composer" onSubmit={e => { e.preventDefault(); ask(input); }}>
            <div className="astral-draft">
              {tail && <div aria-hidden="true" className="astral-ghost"><span>{input}</span>{tail}</div>}
              <input ref={field} autoFocus maxLength={500} aria-label="Ask about your missions"
                aria-autocomplete="inline" aria-describedby={tail ? "astral-completion" : undefined}
                value={input} onChange={e => {
                  setInput(e.target.value);
                  updateSuggestion(e.target);
                }}
                onSelect={e => { if (e.target.selectionStart !== input.length) setSuggesting(false); }} onKeyDown={handleKey}
                placeholder="Add a task or ask for a plan…"/>
            </div>
            <button aria-label="Send question" disabled={pending || !input.trim()}
              className={`p-2 rounded-lg disabled:opacity-40 bg-gradient-to-r ${theme.accent} ${theme.accentText}`}><ArrowUp size={18}/></button>
          </form>
          </>}
          <p className={`text-xs text-center ${theme.subtle}`}>Only Add saves a task · Closing clears this chat</p>
        </div>
      </div>
    </dialog>
  );
}

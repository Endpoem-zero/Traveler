import React, { useState } from "react";
import { Plus, Pin, Trash2, BookOpen, Check } from "lucide-react";
import { uid } from "./model.js";
export default function Notes({ state, setState }) {
  const [active, setActive] = useState(state.notes[0]?.id),
    [query, setQuery] = useState("");
  const notes = [...state.notes]
    .sort((a, b) => Number(b.pinned) - Number(a.pinned))
    .filter((n) => (n.title + n.text).includes(query));
  const note = state.notes.find((n) => n.id === active) || notes[0];
  const create = () => {
    const n = {
      id: uid(),
      title: "新的手记",
      text: "",
      album: "",
      tasks: [],
      pinned: false,
      updated: new Date().toISOString(),
    };
    setState((s) => ({ ...s, notes: [n, ...s.notes] }));
    setActive(n.id);
  };
  const patch = (values) =>
    setState((s) => ({
      ...s,
      notes: s.notes.map((n) =>
        n.id === note.id
          ? { ...n, ...values, updated: new Date().toISOString() }
          : n,
      ),
    }));
  const remove = () => {
    if (confirm("删除「" + note.title + "」及其中的清单？")) {
      setState((s) => ({
        ...s,
        notes: s.notes.filter((n) => n.id !== note.id),
      }));
      setActive(null);
    }
  };
  return (
    <div className="page notes-page">
      <div className="notes-layout">
        <aside className="notes-list">
          <div className="notes-list-head">
            <span>我的手记</span>
            <button
              aria-label="新建手记"
              className="round-btn"
              onClick={create}
            >
              <Plus size={16} />
            </button>
          </div>
          <input
            className="note-search"
            placeholder="搜索手记…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {notes.map((n) => (
            <button
              key={n.id}
              className={n.id === note?.id ? "note-row active" : "note-row"}
              onClick={() => setActive(n.id)}
            >
              <div className="note-pin">
                {n.pinned ? <Pin size={13} /> : <BookOpen size={13} />}
              </div>
              <div>
                <strong>{n.title || "无标题"}</strong>
                <span>{n.text?.slice(0, 24) || "开始写下此刻…"}</span>
                <small>
                  {new Date(n.updated || Date.now()).toLocaleDateString(
                    "zh-CN",
                  )}
                  {n.demo ? " · 示例" : ""}
                </small>
              </div>
            </button>
          ))}
        </aside>
        {note ? (
          <div className="note-editor">
            <div className="note-editor-top">
              <span className="section-kicker">A NOTE TO YOURSELF</span>
              <div>
                <button
                  aria-label={note.pinned ? "取消置顶" : "置顶手记"}
                  className={"icon-btn " + (note.pinned ? "is-pinned" : "")}
                  onClick={() => patch({ pinned: !note.pinned })}
                >
                  <Pin size={16} />
                </button>
                <button
                  aria-label="删除手记"
                  className="icon-btn"
                  onClick={remove}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <input
              aria-label="手记标题"
              className="note-title"
              value={note.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <div className="note-meta">
              <span>
                {new Date(note.updated || Date.now()).toLocaleString("zh-CN")}
              </span>
              <span>·</span>
              <span>自动保存到本地</span>
            </div>
            <label className="note-album">
              关联旅行
              <select
                value={note.album || ""}
                onChange={(e) => patch({ album: e.target.value })}
              >
                <option value="">独立手记</option>
                {[
                  ...new Set(state.records.map((r) => r.album).filter(Boolean)),
                ].map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
            </label>
            <textarea
              aria-label="手记正文"
              className="note-body"
              value={note.text}
              placeholder="写下所见、所感，或下一次出发的计划…"
              onChange={(e) => patch({ text: e.target.value })}
            />
            <div className="note-checklist">
              <div className="check-head">
                <span>
                  出发前的小清单 ·{" "}
                  {(note.tasks || []).filter((t) => t.done).length}/
                  {note.tasks?.length || 0}
                </span>
                <button
                  className="text-btn"
                  onClick={() =>
                    patch({
                      tasks: [
                        ...(note.tasks || []),
                        { id: uid(), text: "", done: false },
                      ],
                    })
                  }
                >
                  <Plus size={15} /> 添加项目
                </button>
              </div>
              {(note.tasks || []).map((t) => (
                <div
                  className={"check-row " + (t.done ? "done" : "")}
                  key={t.id}
                >
                  <input
                    aria-label={"完成" + (t.text || "任务")}
                    type="checkbox"
                    checked={t.done}
                    onChange={() =>
                      patch({
                        tasks: note.tasks.map((x) =>
                          x.id === t.id ? { ...x, done: !x.done } : x,
                        ),
                      })
                    }
                  />
                  <input
                    aria-label="清单内容"
                    type="text"
                    value={t.text}
                    placeholder="写一件要做的小事…"
                    onChange={(e) =>
                      patch({
                        tasks: note.tasks.map((x) =>
                          x.id === t.id ? { ...x, text: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <button
                    aria-label="删除清单项"
                    className="icon-btn"
                    onClick={() =>
                      patch({ tasks: note.tasks.filter((x) => x.id !== t.id) })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="empty">
            <BookOpen size={28} />
            <h3>写下第一条手记</h3>
            <p>计划要去的地方，也记录路上的感受。</p>
            <button className="primary" onClick={create}>
              <Plus size={16} /> 新建手记
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

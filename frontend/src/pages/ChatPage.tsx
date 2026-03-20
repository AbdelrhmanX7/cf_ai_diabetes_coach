import { useState, useEffect } from "react";
import ChatContainer from "../components/ChatContainer";
import ChatInput from "../components/ChatInput";
import type { Message } from "../components/MessageBubble";
import { sendMessage, getHistory } from "../lib/api";
import { clearToken } from "../lib/auth";

interface ChatPageProps {
  onLogout: () => void;
}

export default function ChatPage({ onLogout }: ChatPageProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function loadHistory() {
      try {
        const history = await getHistory();
        const restored: Message[] = history.map((m) => ({
          id: crypto.randomUUID(),
          role: m.role as "user" | "assistant",
          content: m.content,
        }));
        setMessages(restored);
      } catch {
        // Silently fail - just start with empty chat
      }
    }
    loadHistory();
  }, []);

  async function handleSend(text: string) {
    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: text,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const result = await sendMessage(text);
      const aiMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: result.response,
        action: result.action,
        data: result.data,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      if (err.message === "Unauthorized" || err.message === "Invalid or expired token") {
        clearToken();
        onLogout();
        return;
      }
      const errorMsg: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "Sorry, something went wrong. Please try again.",
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setLoading(false);
    }
  }

  function handleLogout() {
    clearToken();
    onLogout();
  }

  return (
    <div className="chat-page">
      <header className="chat-header">
        <h1>Diabetes Coach</h1>
        <button onClick={handleLogout} className="logout-btn">
          Log out
        </button>
      </header>
      <ChatContainer messages={messages} loading={loading} />
      <ChatInput onSend={handleSend} disabled={loading} />
    </div>
  );
}

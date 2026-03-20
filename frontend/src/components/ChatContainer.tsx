import { useEffect, useRef } from "react";
import MessageBubble from "./MessageBubble";
import type { Message } from "./MessageBubble";

interface ChatContainerProps {
  messages: Message[];
  loading: boolean;
}

export default function ChatContainer({
  messages,
  loading,
}: ChatContainerProps) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  return (
    <div className="chat-container">
      {messages.length === 0 && (
        <div className="welcome">
          <h2>Welcome to Diabetes Coach</h2>
          <p>
            Tell me about your glucose readings, insulin doses, or meals and
            I'll log them for you. You can also ask me about your trends.
          </p>
          <p className="examples">
            Try: "glucose 140, took 5 units novolog, had oatmeal 45g carbs"
          </p>
        </div>
      )}
      {messages.map((msg) => (
        <MessageBubble key={msg.id} {...msg} />
      ))}
      {loading && (
        <div className="message assistant">
          <div className="bubble typing">
            <span></span>
            <span></span>
            <span></span>
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}

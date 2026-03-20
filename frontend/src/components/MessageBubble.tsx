import LogCard from "./LogCard";

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  action?: string;
  data?: any;
}

export default function MessageBubble({ role, content, action, data }: Message) {
  return (
    <div className={`message ${role}`}>
      <div className="bubble">
        <p>{content}</p>
        {action === "log" && data && <LogCard data={data} />}
      </div>
    </div>
  );
}

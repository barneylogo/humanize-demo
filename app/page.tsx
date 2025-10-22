"use client";

import type React from "react";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Send, Loader2 } from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
  isComplete?: boolean;
}

interface ChatPanelProps {
  title: string;
  badge: string;
  badgeColor: string;
  messages: Message[];
  isLoading: boolean;
}

function ChatPanel({
  title,
  badge,
  badgeColor,
  messages,
  isLoading,
}: ChatPanelProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  return (
    <div className="flex flex-col h-full border-r border-border/50 last:border-r-0">
      <div className="p-4 border-b border-border/50 bg-card/50 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium ${badgeColor}`}
          >
            {badge}
          </span>
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex ${
              message.role === "user" ? "justify-end" : "justify-start"
            } animate-in fade-in slide-in-from-bottom-2 duration-300`}
          >
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                message.role === "user"
                  ? "bg-gradient-to-br from-[#667eea] to-[#764ba2] text-white shadow-lg"
                  : "bg-card text-card-foreground border border-border/50 shadow-sm"
              }`}
            >
              <p className="text-sm leading-relaxed whitespace-pre-wrap">
                {message.content}
              </p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="bg-card text-card-foreground border border-border/50 rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="flex gap-1">
                  <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                  <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                  <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce"></span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}

export default function Page() {
  const [input, setInput] = useState("");
  const [standardMessages, setStandardMessages] = useState<Message[]>([]);
  const [humanizedMessages, setHumanizedMessages] = useState<Message[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "disconnected" | "error"
  >("disconnected");

  useEffect(() => {
    // Check backend connection on mount
    fetch("https://humanizer-chat-api.onrender.com")
      .then(() => setConnectionStatus("connected"))
      .catch(() => setConnectionStatus("error"));
  }, []);

  const handleStream = async (message: string, humanize: boolean) => {
    try {
      const response = await fetch(
        "https://humanizer-chat-api.onrender.com/chat/stream",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message,
            humanize,
            persona: "default",
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No reader available");
      }

      let accumulatedContent = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split("\n");

        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const data = line.slice(6);

            try {
              const parsed = JSON.parse(data);

              if (parsed.done) {
                // Mark message as complete
                if (humanize) {
                  setHumanizedMessages((prev) => {
                    const newMessages = [...prev];
                    if (newMessages.length > 0) {
                      newMessages[newMessages.length - 1].isComplete = true;
                    }
                    return newMessages;
                  });
                } else {
                  setStandardMessages((prev) => {
                    const newMessages = [...prev];
                    if (newMessages.length > 0) {
                      newMessages[newMessages.length - 1].isComplete = true;
                    }
                    return newMessages;
                  });
                }
                break;
              }

              if (parsed.content) {
                accumulatedContent += parsed.content;

                // Update the last message with accumulated content
                if (humanize) {
                  setHumanizedMessages((prev) => {
                    const newMessages = [...prev];
                    if (
                      newMessages.length > 0 &&
                      newMessages[newMessages.length - 1].role === "assistant"
                    ) {
                      newMessages[newMessages.length - 1].content =
                        accumulatedContent;
                    } else {
                      newMessages.push({
                        role: "assistant",
                        content: accumulatedContent,
                      });
                    }
                    return newMessages;
                  });
                } else {
                  setStandardMessages((prev) => {
                    const newMessages = [...prev];
                    if (
                      newMessages.length > 0 &&
                      newMessages[newMessages.length - 1].role === "assistant"
                    ) {
                      newMessages[newMessages.length - 1].content =
                        accumulatedContent;
                    } else {
                      newMessages.push({
                        role: "assistant",
                        content: accumulatedContent,
                      });
                    }
                    return newMessages;
                  });
                }
              }
            } catch (e) {
              console.error("[v0] Failed to parse SSE data:", e);
            }
          }
        }
      }
    } catch (error) {
      console.error("[v0] Stream error:", error);
      setConnectionStatus("error");

      // Add error message
      const errorMessage = {
        role: "assistant" as const,
        content:
          "Error: Could not connect to backend. Please ensure the FastAPI server is running on https://humanizer-chat-api.onrender.com",
        isComplete: true,
      };

      if (humanize) {
        setHumanizedMessages((prev) => [...prev, errorMessage]);
      } else {
        setStandardMessages((prev) => [...prev, errorMessage]);
      }
    }
  };

  const handleCompareStream = async (
    message: string,
    persona: string = "You are a friendly companion in a role-play chat"
  ) => {
    try {
      const response = await fetch(
        "https://humanizer-chat-api.onrender.com/chat/compare",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message,
            persona,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error("No reader available");
      }

      let buffer = "";
      let humanizedContent = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        buffer += chunk;
        const lines = buffer.split("\n");

        // Keep the last incomplete line in the buffer
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (line.trim().startsWith("data: ")) {
            const data = line.trim().slice(6);

            try {
              const parsed = JSON.parse(data);

              if (parsed.error) {
                console.error("[v0] Server error:", parsed.error);
                setConnectionStatus("error");

                const errorMessage = {
                  role: "assistant" as const,
                  content: `❌ Error: ${parsed.error}`,
                  isComplete: true,
                };
                setStandardMessages((prev) => [...prev, errorMessage]);
                setHumanizedMessages((prev) => [...prev, errorMessage]);
                return;
              }

              if (parsed.type === "standard") {
                // Standard response received - display it completely
                if (parsed.content) {
                  setStandardMessages((prev) => [
                    ...prev,
                    {
                      role: "assistant",
                      content: parsed.content,
                      isComplete: parsed.done || false,
                    },
                  ]);
                }
              } else if (parsed.type === "humanized") {
                // Humanized response streaming
                if (parsed.done) {
                  // Mark humanized message as complete
                  setHumanizedMessages((prev) => {
                    const newMessages = [...prev];
                    if (
                      newMessages.length > 0 &&
                      newMessages[newMessages.length - 1].role === "assistant"
                    ) {
                      newMessages[newMessages.length - 1].isComplete = true;
                    }
                    return newMessages;
                  });
                } else if (parsed.content) {
                  humanizedContent += parsed.content;

                  // Update or create humanized message
                  setHumanizedMessages((prev) => {
                    const newMessages = [...prev];
                    const lastMessage = newMessages[newMessages.length - 1];

                    if (
                      lastMessage &&
                      lastMessage.role === "assistant" &&
                      !lastMessage.isComplete
                    ) {
                      // Update existing message
                      lastMessage.content = humanizedContent;
                    } else {
                      // Create new message
                      newMessages.push({
                        role: "assistant",
                        content: humanizedContent,
                        isComplete: false,
                      });
                    }
                    return newMessages;
                  });
                }
              }
            } catch (e) {
              console.error("[v0] Failed to parse SSE data:", e, "Data:", data);
            }
          }
        }
      }
    } catch (error) {
      console.error("[v0] Stream error:", error);
      setConnectionStatus("error");

      const errorMessage = {
        role: "assistant" as const,
        content:
          "❌ Error: Could not connect to backend. Please ensure the FastAPI server is running on https://humanizer-chat-api.onrender.com",
        isComplete: true,
      };

      setStandardMessages((prev) => [...prev, errorMessage]);
      setHumanizedMessages((prev) => [...prev, errorMessage]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!input.trim() || isProcessing) return;

    const userMessage = input.trim();
    setInput("");
    setIsProcessing(true);

    // Add user message to both panels
    const newUserMessage: Message = {
      role: "user",
      content: userMessage,
      isComplete: true,
    };
    setStandardMessages((prev) => [...prev, newUserMessage]);
    setHumanizedMessages((prev) => [...prev, newUserMessage]);

    // Call TWO separate endpoints sequentially
    // First: Get standard response (saves to backend global variable)
    await handleStream(userMessage, false);

    // Second: Get humanized version (transforms the saved standard response)
    await handleStream(userMessage, true);

    setIsProcessing(false);
  };

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-gradient-to-r from-[#667eea] to-[#764ba2] opacity-90"></div>
        <div className="relative z-10 px-6 py-8 text-center">
          <h1 className="text-3xl font-bold text-white mb-2 text-balance">
            AI Humanizer Chat Demo
          </h1>
          <p className="text-white/90 text-sm">
            Compare Standard vs Humanized AI Responses
          </p>

          {/* Connection Status */}
          <div className="mt-4 flex items-center justify-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                connectionStatus === "connected"
                  ? "bg-green-400"
                  : connectionStatus === "error"
                  ? "bg-red-400"
                  : "bg-yellow-400"
              }`}
            ></div>
            <span className="text-xs text-white/80">
              {connectionStatus === "connected"
                ? "Connected"
                : connectionStatus === "error"
                ? "Backend Disconnected"
                : "Connecting..."}
            </span>
          </div>
        </div>
      </header>

      {/* Chat Panels */}
      <div className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden">
        <ChatPanel
          title="Standard Output"
          badge="Standard"
          badgeColor="bg-blue-500/10 text-blue-600 dark:text-blue-400"
          messages={standardMessages}
          isLoading={
            isProcessing &&
            (standardMessages.length === 0 ||
              standardMessages[standardMessages.length - 1]?.role === "user")
          }
        />
        <ChatPanel
          title="Humanized Output"
          badge="Humanized"
          badgeColor="bg-purple-500/10 text-purple-600 dark:text-purple-400"
          messages={humanizedMessages}
          isLoading={
            isProcessing &&
            (humanizedMessages.length === 0 ||
              humanizedMessages[humanizedMessages.length - 1]?.role === "user")
          }
        />
      </div>

      {/* Input Area */}
      <div className="border-t border-border/50 bg-card/50 backdrop-blur-sm p-4">
        <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message here..."
              disabled={isProcessing}
              className="flex-1 px-4 py-3 rounded-xl border border-input bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            />
            <Button
              type="submit"
              disabled={isProcessing || !input.trim()}
              className="px-6 bg-gradient-to-r from-[#667eea] to-[#764ba2] hover:opacity-90 text-white rounded-xl transition-all disabled:opacity-50"
            >
              {isProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

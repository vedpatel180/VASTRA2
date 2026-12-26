import { ArrowUpRight, MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { AiServiceError, askCatalogChat } from '../lib/aiClient';
import { groundChatProductCards, type CatalogChatMessage } from '../lib/aiGrounding';
import { useLocale } from '../lib/locale-context';
import type { Product } from '../types';
import { ProductImage } from './ProductImage';

interface CatalogChatWidgetProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  defaultOpen?: boolean;
}

const STARTER_PROMPTS = [
  'Describe the Aurelia cashmere coat',
  'Which silk shirts are in stock?',
  'How do I care for the linen blazer?',
];

function createWelcomeMessage(): CatalogChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    text: 'Ask about any VASTRA garment — fabric composition, fit, care instructions, sizing, origin, price, live stock, or published client reviews.',
    followUpSuggestions: STARTER_PROMPTS,
    createdAt: new Date().toISOString(),
  };
}

export function CatalogChatWidget({ products, onSelectProduct, defaultOpen = false }: CatalogChatWidgetProps) {
  const { money } = useLocale();
  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState<CatalogChatMessage[]>(() => [createWelcomeMessage()]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [lastFailedQuestion, setLastFailedQuestion] = useState('');
  const [quotaInfo, setQuotaInfo] = useState<{ remaining: number; limit: number } | null>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, error, open]);

  const sendQuestion = async (rawQuestion: string, appendUserTurn = true) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    setError('');
    setLastFailedQuestion('');
    setInput('');

    const historyForRequest = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    if (appendUserTurn) {
      const userMessage: CatalogChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: question,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);
    }

    setLoading(true);
    try {
      const res = await askCatalogChat({
        message: question,
        history: historyForRequest,
      });

      const assistantMessage: CatalogChatMessage = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        text: res.reply,
        referencedProductIds: res.referencedProductIds,
        followUpSuggestions: res.followUpSuggestions,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMessage]);
      setQuotaInfo({ remaining: res.remainingQuota, limit: res.dailyLimit });
    } catch (err) {
      setError(
        err instanceof AiServiceError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to answer right now. Please try again.',
      );
      setLastFailedQuestion(question);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendQuestion(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(input);
    }
  };

  const handleClear = () => {
    setMessages([createWelcomeMessage()]);
    setError('');
    setLastFailedQuestion('');
    setInput('');
    inputRef.current?.focus();
  };

  const handleOpenProduct = (product: Product) => {
    onSelectProduct(product);
    setOpen(false);
  };

  const lastAssistantId = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  return (
    <div className="fixed right-4 bottom-4 z-40 sm:right-6 sm:bottom-6">
      {open ? (
        <section
          role="dialog"
          aria-modal="false"
          aria-label="VASTRA Client Desk AI chat"
          className="flex h-[min(78vh,620px)] w-[min(92vw,410px)] flex-col border border-[#262421] bg-[#0C0C0B] text-[#F5F2EC] shadow-[0_24px_70px_rgba(0,0,0,0.72)]"
        >
          <header className="flex items-center justify-between border-b border-[#262421] bg-[#141413] px-4 py-3.5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#C7A683]" />
                <h2 className="font-display text-lg leading-none tracking-[0.02em] text-[#F5F2EC]">
                  VASTRA Client Desk
                </h2>
              </div>
              <p className="mt-1 text-[11px] tracking-[0.04em] text-[#A49E95]">
                Answers from live catalog &amp; published reviews
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleClear}
                title="Clear chat"
                aria-label="Clear chat"
                className="flex h-8 w-8 items-center justify-center border border-transparent text-[#A49E95] transition-colors hover:border-[#262421] hover:bg-[#1C1B19] hover:text-[#F5F2EC]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close chat"
                aria-label="Close chat"
                className="flex h-8 w-8 items-center justify-center border border-transparent text-[#A49E95] transition-colors hover:border-[#262421] hover:bg-[#1C1B19] hover:text-[#F5F2EC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const cards = isUser ? [] : groundChatProductCards(msg.referencedProductIds, products, 4);
              const showSuggestions =
                !isUser &&
                !loading &&
                msg.id === lastAssistantId &&
                Array.isArray(msg.followUpSuggestions) &&
                msg.followUpSuggestions.length > 0;

              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'border border-[#C7A683]/45 bg-[#1D1A16] text-[#F5F2EC]'
                        : 'border border-[#262421] bg-[#141413] text-[#E6E2D9]'
                    }`}
                  >
                    {msg.text}
                  </div>

                  {cards.length > 0 && (
                    <div className="mt-2.5 grid w-full grid-cols-1 gap-2">
                      {cards.map((card) => (
                        <button
                          key={card.productId}
                          type="button"
                          onClick={() => handleOpenProduct(card.product)}
                          className="group flex w-full items-center gap-3 border border-[#262421] bg-[#141413] p-2 text-left transition-colors hover:border-[#C7A683]/60 hover:bg-[#1A1917]"
                        >
                          <div className="h-16 w-12 shrink-0 overflow-hidden bg-[#1C1B19]">
                            <ProductImage
                              src={card.image}
                              alt={card.name}
                              objectPosition={card.objectPosition}
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="line-clamp-2 text-xs font-medium leading-snug text-[#F5F2EC]">
                              {card.name}
                            </p>
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#A49E95]">
                              <span className="tabular-nums text-[#E6E2D9]">{money(card.priceCents)}</span>
                              <span className={card.inStock ? 'text-[#C7A683]' : 'text-[#7F7970]'}>
                                {card.inStock ? 'In stock' : 'Sold out'}
                              </span>
                            </div>
                          </div>
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#A49E95] transition-colors group-hover:text-[#C7A683]" />
                        </button>
                      ))}
                    </div>
                  )}

                  {showSuggestions && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {msg.followUpSuggestions!.map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => void sendQuestion(suggestion)}
                          className="border border-[#262421] bg-[#141413] px-2.5 py-1.5 text-left text-[11px] leading-tight text-[#D7D1C7] transition-colors hover:border-[#C7A683]/70 hover:text-[#F5F2EC]"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start">
                <div className="border border-[#262421] bg-[#141413] px-3.5 py-2.5 text-xs text-[#A49E95]">
                  Checking catalog details...
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="border border-[#6D3B32] bg-[#1F1513] px-3.5 py-2.5 text-xs leading-relaxed text-[#E7BEB6]"
              >
                <p>{error}</p>
                {lastFailedQuestion && (
                  <button
                    type="button"
                    onClick={() => void sendQuestion(lastFailedQuestion, false)}
                    className="mt-2 border border-[#E7BEB6]/40 px-2.5 py-1 text-[11px] text-[#F5F2EC] transition-colors hover:bg-[#2C1E1B]"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            <div ref={endRef} />
          </div>

          <form onSubmit={handleSubmit} className="border-t border-[#262421] bg-[#141413] p-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={800}
                placeholder="Ask about fabric, fit, care, price, or stock..."
                aria-label="Ask about any VASTRA garment"
                className="max-h-24 min-h-[38px] flex-1 resize-none border border-[#262421] bg-[#0C0C0B] px-3 py-2 text-[13px] text-[#F5F2EC] placeholder:text-[#7E786F] focus:border-[#C7A683] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Send message"
                className="flex h-[38px] w-[38px] shrink-0 items-center justify-center bg-[#F5F2EC] text-[#0C0C0B] transition-colors hover:bg-[#DDD7CC] disabled:cursor-not-allowed disabled:bg-[#262421] disabled:text-[#7E786F]"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] tracking-[0.04em] text-[#7E786F]">
              <span>Enter to send · Shift+Enter new line</span>
              {quotaInfo && (
                <span className="tabular-nums">
                  {quotaInfo.remaining}/{quotaInfo.limit} today
                </span>
              )}
            </div>
          </form>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ask VASTRA AI chat"
          className="flex items-center gap-2.5 border border-[#C7A683]/60 bg-[#141413] px-4 py-3 text-xs font-medium tracking-[0.08em] text-[#F5F2EC] shadow-[0_12px_36px_rgba(0,0,0,0.55)] transition-colors hover:border-[#C7A683] hover:bg-[#1C1B19]"
        >
          <MessageSquare className="h-4 w-4 text-[#C7A683]" />
          <span>Ask VASTRA</span>
        </button>
      )}
    </div>
  );
}

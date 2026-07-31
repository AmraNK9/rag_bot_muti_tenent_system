import React, { useState, useEffect, useRef, useCallback, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useChatbot } from '../../../contexts/ChatbotContext';
import { useToast } from '../../../contexts/ToastContext';
import { Bot, User, AlertTriangle, MessageSquare } from 'lucide-react';
import type { Conversation, Message } from '../../../types';
import { getConversations, getMessages, getMessagesSince, replyToConversation, getChatSessionStatus, toggleChatTakeover, getActionRequests, resolveActionRequest } from '../../../api/client';
import {
  getCachedMessages,
  getMaxCachedId,
  getCachedCount,
  cacheMessages,
  cacheSingleMessage,
  getOlderCachedMessages,
} from '../../../services/messageCache';

// Generate a unique hue per sender_id for visual variety in avatars
function hashAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = id.charCodeAt(i) + ((hash << 5) - hash);
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 55%, 30%)`;
}

interface ChatsTabProps {
  currentTab?: string;
  onActionCountChange?: (count: number) => void;
}

export const ChatsTab: React.FC<ChatsTabProps> = ({ currentTab = 'chats', onActionCountChange }) => {
  const { chatbot, socket } = useChatbot();
  const { showToast } = useToast();
  const { t } = useTranslation('chats');
  const { t: tc } = useTranslation('common');

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [activeSender, setActiveSender] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Pagination / Infinite scroll states
  const [totalMessages, setTotalMessages] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const chatMessagesRef = useRef<HTMLDivElement>(null);

  // Human Takeover state
  const [isTakeoverMode, setIsTakeoverMode] = useState(false);
  const [togglingTakeover, setTogglingTakeover] = useState(false);

  // Action Requests state
  const [actionRequests, setActionRequests] = useState<any[]>([]);

  // Guarantee scroll runs AFTER React has completely painted the messages to the screen
  const scrollToBottom = useCallback((behavior: 'auto' | 'smooth' = 'auto') => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        messagesEndRef.current?.scrollIntoView({ behavior });
      });
    });
  }, []);

  // Keep parent in sync with badge count (using actionRequests length)
  useEffect(() => {
    if (onActionCountChange) {
      onActionCountChange(actionRequests.length);
    }
  }, [actionRequests.length, onActionCountChange]);

  const CONV_CACHE_KEY = 'chatbot_conversations_cache_' + (chatbot?.id || '');

  const sortConversations = (list: Conversation[]) =>
    [...list].sort((a, b) => {
      if (a.sender_id === 'system') return -1;
      if (b.sender_id === 'system') return 1;
      return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime();
    });

  const loadConversations = useCallback(async (silent = false) => {
    // Step 1: Show cached conversations instantly
    if (!silent) {
      try {
        const cached = localStorage.getItem(CONV_CACHE_KEY);
        if (cached) {
          const parsed = JSON.parse(cached) as Conversation[];
          setConversations(sortConversations(parsed));
        }
      } catch {}
      setLoadingConvs(true);
    }

    // Step 2: Background API sync
    try {
      const data = await getConversations();
      const rawList: Conversation[] = data.conversations || [];
      const sorted = sortConversations(rawList);
      setConversations(sorted);
      // Update cache for next app open
      localStorage.setItem(CONV_CACHE_KEY, JSON.stringify(rawList));

      // Step 3: Fetch Action Requests
      const actionsData = await getActionRequests();
      if (actionsData.success) {
        setActionRequests(actionsData.actions || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoadingConvs(false);
    }
  }, []);

  // Track which chats have been background-synced during this connected session
  const syncedSendersRef = useRef<Set<string>>(new Set());

  /**
   * Cache-First message loading with Smart Silent Sync
   *
   * - Cache exists → display instantly (0 latency)
   * - Then, do a SILENT background delta sync *only once* per active connection
   * - If user exits and re-enters chat while connected, API is NOT called again
   */
  const loadMessages = useCallback(async (senderId: string) => {
    setLoadingMsgs(true);
    try {
      const cached = await getCachedMessages(chatbot?.id || '', senderId, 50);
      await getCachedCount(chatbot?.id || '', senderId);

      if (cached.length > 0) {
        // Cache hit — instant display (zero latency)
        setMessages(cached);
        // We don't know the true server total from cache alone, so we allow infinite scroll
        // to eventually hit the API by setting totalMessages to Infinity. 
        // The API fallback in loadMoreMessages will correct this with the true total.
        setTotalMessages(Infinity);

        // Smart Silent Sync: only sync if we haven't synced this chat yet in this session
        if (!syncedSendersRef.current.has(senderId)) {
          const maxId = await getMaxCachedId(chatbot?.id || '', senderId);
          try {
            const deltaData = await getMessagesSince(senderId, maxId);
            const newMsgs: Message[] = deltaData.messages || [];
            if (newMsgs.length > 0) {
              await cacheMessages(newMsgs);
              const sorted = [...newMsgs].reverse();
              setMessages(prev => {
                const existingIds = new Set(prev.map(m => m.id));
                const unique = sorted.filter(m => !existingIds.has(m.id));
                return [...prev, ...unique];
              });
              scrollToBottom('smooth');
            }
            // Mark as synced for this session so we don't call API again if user re-enters
            if (socket?.connected) {
              syncedSendersRef.current.add(senderId);
            }
          } catch (syncErr) {
            console.warn('[SilentSync] Background sync failed:', syncErr);
          }
        }
      } else {
        // Cache miss — first-ever open, full fetch from API
        const data = await getMessages(senderId, 50, 0);
        const rawMsgs: Message[] = data.messages || [];
        setMessages([...rawMsgs].reverse());
        setTotalMessages(data.total || 0);
        await cacheMessages(rawMsgs);
        if (socket?.connected) {
          syncedSendersRef.current.add(senderId);
        }
      }

      // Locally clear unread badge (no API call)
      setConversations(prev =>
        prev.map(c => c.sender_id === senderId ? { ...c, unread_count: 0 } : c)
      );
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingMsgs(false);
    }
  }, [socket]);

  // Track scroll height before prepending older messages so we can anchor perfectly
  const scrollAdjustmentRef = useRef<number | null>(null);

  /**
   * Infinite scroll up — load older messages
   * Try cache first, then fall back to API
   */
  const loadMoreMessages = async () => {
    if (!activeSender || loadingMore || messages.length >= totalMessages) return;
    setLoadingMore(true);
    const container = chatMessagesRef.current;

    try {
      if (container) {
        scrollAdjustmentRef.current = container.scrollHeight;
      }

      const oldestDisplayedId = messages.length > 0 ? messages[0].id : Infinity;
      const olderCached = await getOlderCachedMessages(chatbot?.id || '', activeSender, oldestDisplayedId, 50);

      if (olderCached.length > 0) {
        setMessages(prev => [...olderCached, ...prev]);
      } else {
        const data = await getMessages(activeSender, 50, messages.length);
        const olderMessages = (data.messages || []).reverse();
        setMessages(prev => [...olderMessages, ...prev]);
        setTotalMessages(data.total || 0);
        await cacheMessages(data.messages || []);
      }
    } catch (e) {
      console.error('Failed to load older messages:', e);
    } finally {
      setLoadingMore(false);
    }
  };

  // Synchronously adjust scroll position right AFTER DOM updates but BEFORE browser paints
  // This guarantees absolutely 0 flicker when older messages are prepended.
  useLayoutEffect(() => {
    if (scrollAdjustmentRef.current !== null && chatMessagesRef.current) {
      const container = chatMessagesRef.current;
      const heightIncrease = container.scrollHeight - scrollAdjustmentRef.current;
      container.scrollTop += heightIncrease;
      scrollAdjustmentRef.current = null;
    }
  }, [messages]);

  const handleScroll = () => {
    const container = chatMessagesRef.current;
    // Use a small threshold (e.g. < 5) instead of strictly === 0, as mobile devices
    // with bounce scrolling or fractional pixels might never hit exactly 0.
    if (container && container.scrollTop < 5 && messages.length < totalMessages && !loadingMore && !loadingMsgs) {
      loadMoreMessages();
    }
  };

  useEffect(() => {
    if (chatbot) loadConversations();
  }, [chatbot, loadConversations]);

  // WebSocket: real-time messages + app-level reconnect sync
  useEffect(() => {
    if (!socket) return;

    // Real-time message handler
    const handleNewMessage = (msg: any) => {
      if (String(msg.chatbot_id) !== String(chatbot?.id)) return;
      // 1. Cache immediately
      cacheSingleMessage(msg).catch(err => console.warn('[Cache] Failed to cache socket message:', err));

      // 2. Update conversation list locally (preview + badge + sort)
      setConversations(prev => {
        const exists = prev.find(c => String(c.sender_id) === String(msg.sender_id));
        if (exists) {
          const updated = prev.map(c =>
            String(c.sender_id) === String(msg.sender_id)
              ? {
                  ...c,
                  last_message: msg.message,
                  last_sender_type: msg.sender_type,
                  last_reply_source: msg.reply_source,
                  last_message_at: msg.sent_date,
                  // If this chat is currently open, don't increment unread
                  unread_count: activeSender === msg.sender_id ? 0 : Number(c.unread_count || 0) + 1,
                }
              : c
          );
          const sorted = sortConversations(updated);
          // Persist to localStorage for next app open
          try { localStorage.setItem(CONV_CACHE_KEY, JSON.stringify(sorted)); } catch {}
          return sorted;
        } else {
          // If a completely new user messages, insert a placeholder instantly
          // and fetch from API with a delay to avoid DB race conditions.
          const newConv = {
            sender_id: msg.sender_id,
            profile_data: {
              first_name: msg.sender_name || 'New User',
              username: '',
            },
            last_message: msg.message,
            last_sender_type: msg.sender_type,
            last_reply_source: msg.reply_source,
            last_message_at: msg.sent_date,
            unread_count: 1,
            chatbot_id: msg.chatbot_id || ''
          };
          
          setTimeout(() => loadConversations(true), 1500);
          
          const sorted = sortConversations([...prev, newConv as any]);
          try { localStorage.setItem(CONV_CACHE_KEY, JSON.stringify(sorted)); } catch {}
          return sorted;
        }
      });

      // 3. If the message belongs to the active conversation, append in real-time
      if (activeSender && String(msg.sender_id) === String(activeSender)) {
        setMessages(prev => {
          if (prev.some(m => m.id === msg.id)) return prev;
          const newMsgs = [...prev, msg];
          scrollToBottom('smooth');
          return newMsgs;
        });
      }
    };

    // App-level reconnect sync: when WebSocket reconnects after a disconnect,
    // delta-sync all cached conversations to fill any gaps
    const handleReconnect = async () => {
      console.log('[Socket] Reconnected — running app-level delta sync');
      
      // Clear the synced memory so next chat entry forces a gap-fill sync
      syncedSendersRef.current.clear();
      
      loadConversations(true);

      // Sync messages for the active conversation if any
      if (activeSender) {
        try {
          const maxId = await getMaxCachedId(chatbot?.id || '', activeSender);
          if (maxId > 0) {
            const deltaData = await getMessagesSince(activeSender, maxId);
            const newMsgs: Message[] = deltaData.messages || [];
            if (newMsgs.length > 0) {
              await cacheMessages(newMsgs);
              const sorted = [...newMsgs].reverse();
              setMessages(prev => {
                const existingIds = new Set(prev.map(m => m.id));
                const unique = sorted.filter(m => !existingIds.has(m.id));
                return [...prev, ...unique];
              });
              scrollToBottom('smooth');
            }
          }
        } catch (err) {
          console.warn('[DeltaSync] Reconnect sync failed:', err);
        }
      }
    };

    const handleTakeoverChanged = (data: { senderId: string; isTakeoverMode: boolean }) => {
      if (activeSender === data.senderId) {
        setIsTakeoverMode(data.isTakeoverMode);
      }
    };
    const handleNewActionRequest = (action: any) => {
      setActionRequests(prev => {
        if (prev.find(a => a.id === action.id)) return prev;
        return [action, ...prev];
      });
    };

    socket.on('new_message', handleNewMessage);
    socket.on('takeover_changed', handleTakeoverChanged);
    socket.on('new_action_request', handleNewActionRequest);
    socket.io.on('reconnect', handleReconnect);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('takeover_changed', handleTakeoverChanged);
      socket.off('new_action_request', handleNewActionRequest);
      socket.io.off('reconnect', handleReconnect);
    };
  }, [socket, activeSender, loadConversations]);

  const shouldScrollToBottomRef = useRef(false);

  // Scroll to bottom reliably on initial load when loading is done
  useLayoutEffect(() => {
    if (shouldScrollToBottomRef.current && !loadingMsgs && messages.length > 0) {
      if (messagesEndRef.current) {
        messagesEndRef.current.scrollIntoView({ behavior: 'auto' });
      }
      shouldScrollToBottomRef.current = false;
    }
  }, [loadingMsgs, messages]);

  const openChat = async (senderId: string) => {
    setActiveSender(senderId);
    shouldScrollToBottomRef.current = true;
    loadMessages(senderId);

    // Fetch takeover status
    try {
      if (senderId !== 'system') {
        const res = await getChatSessionStatus(senderId);
        setIsTakeoverMode(res.is_human_takeover);
      } else {
        setIsTakeoverMode(false);
      }
    } catch (e) {
      console.error('Failed to get chat session status:', e);
    }
  };

  const closeChat = () => {
    setActiveSender(null);
    setMessages([]);
    setReplyText('');
    setTotalMessages(0);
    setLoadingMore(false);
  };

  const handleSend = async () => {
    if (!replyText.trim() || !activeSender || sendingReply) return;
    setSendingReply(true);
    const text = replyText;
    setReplyText('');
    try {
      const data = await replyToConversation(activeSender, text);
      if (data.success && data.message) {
        // Append the new message immediately to the message list without triggering a full loadMessages spinner
        setMessages((prev) => {
          if (prev.some((m) => m.id === data.message.id)) return prev;
          const newMsgs = [...prev, data.message];
          scrollToBottom('smooth');
          return newMsgs;
        });
        // Silently refresh the conversations list in the background to update the previews/badges
        loadConversations(true);
      }
    } catch (e: any) {
      showToast('error', tc('error.sendFailed'), e?.response?.data?.error || tc('tryAgain'));
      setReplyText(text);
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleTakeover = async (takeover: boolean) => {
    if (!activeSender || togglingTakeover) return;
    setTogglingTakeover(true);
    try {
      const res = await toggleChatTakeover(activeSender, takeover);
      setIsTakeoverMode(res.is_human_takeover);
      showToast('success', takeover ? 'Took over chat from AI' : 'Released chat back to AI');
    } catch (e: any) {
      showToast('error', 'Failed to toggle takeover', e?.response?.data?.error);
    } finally {
      setTogglingTakeover(false);
    }
  };

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return t('today');
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return t('yesterday');
    return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  return (
    <div className="chats-view">
      {/* Conversation list */}
      <div className="conv-list-view">
        <div className="conv-list-header">
          <h2>{currentTab === 'actions' ? t('actionTitle') : t('title')}</h2>
        </div>

        {loadingConvs ? (
          <div className="loading-row"><div className="spinner" /> {tc('loading')}</div>
        ) : (function() {
          if (currentTab === 'actions') {
            if (actionRequests.length === 0) {
              return (
                <div className="empty-state" style={{ marginTop: '40px', background: 'var(--bg-surface-2)', padding: '30px', borderRadius: '16px', border: '1px solid var(--border)' }}>
                  <div className="empty-icon" style={{ fontSize: '3rem', color: 'var(--primary)', filter: 'opacity(0.8)' }}>✓</div>
                  <h3>{t('actionInboxZero')}</h3>
                  <p>{t('actionNoPending')}</p>
                </div>
              );
            }
            return actionRequests.map(req => {
              const handleApprove = async (e: React.MouseEvent) => {
                e.stopPropagation();
                try {
                  await resolveActionRequest(req.id);
                  setActionRequests(prev => prev.filter(a => a.id !== req.id));
                  
                  // Open chat
                  openChat(req.sender_id);
                  
                  // Wait briefly for chat to open and takeover mode to sync, then auto-enable takeover
                  setTimeout(async () => {
                    try {
                       await toggleChatTakeover(req.sender_id, true);
                       setIsTakeoverMode(true);
                       setReplyText(`မင်္ဂလာပါခင်ဗျာ။ လူကြီးမင်း ဘာများအကူအညီလိုပါသလဲခင်ဗျာ။`);
                       if (inputRef.current) inputRef.current.focus();
                    } catch(e) { console.error(e); }
                  }, 500);

                } catch (err) {
                  showToast('error', 'Failed to resolve action');
                }
              };

              return (
                <div
                  key={req.id}
                  className="conv-item"
                  onClick={() => openChat(req.sender_id)}
                  style={{
                    borderLeft: '4px solid var(--red)',
                    background: 'var(--bg-surface)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.05)',
                    margin: '10px 15px',
                    borderRadius: '12px',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    padding: '16px'
                  }}
                >
                  <div style={{ display: 'flex', width: '100%', alignItems: 'center', marginBottom: '12px' }}>
                    <div className="conv-avatar" style={{ background: 'var(--red)', color: '#fff', width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><AlertTriangle size={20} /></div>
                    <div style={{ marginLeft: 12, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>{t(`actionTypes.${req.action_type}`, { defaultValue: req.action_type.toUpperCase().replace('_', ' ') })}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        {t('userPrefix')} {req.sender_id} • {req.created_at ? formatTime(req.created_at) : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.95rem', marginBottom: '16px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {req.summary}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                    <button 
                      onClick={(e) => { e.stopPropagation(); openChat(req.sender_id); }}
                      style={{ flex: 1, padding: '10px', borderRadius: '8px', border: '1px solid var(--border)', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}
                    >
                      {t('actionViewChat')}
                    </button>
                    <button 
                      onClick={handleApprove}
                      style={{ flex: 1, padding: '10px', borderRadius: '8px', border: 'none', background: 'var(--red)', color: '#fff', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                    >
                      <User size={16} /> {t('actionApproveReply')}
                    </button>
                  </div>
                </div>
              );
            });
          }

          // Normal Chat List Rendering
          if (conversations.length === 0) {
            return (
              <div className="empty-state">
                <div className="empty-icon"><MessageSquare size={40} color="var(--text-muted)" /></div>
                <h3>{t('emptyTitle')}</h3>
                <p>{t('emptyDesc')}</p>
              </div>
            );
          }

          return conversations.map(c => {
            const isSystem = c.sender_id === 'system';
            let previewText = c.last_message;
            let isActionReq = false;

            if (c.last_message?.startsWith('[ACTION_REQUIRED:')) {
               const match = c.last_message?.match(/\[ACTION_REQUIRED:([^\]]+)\]\s*(.*)/);
               if (match) {
                 previewText = match[2] || 'Action Required';
                 // Only highlight as pending if it's currently in actionRequests
                 isActionReq = actionRequests.some(a => String(a.sender_id) === String(c.sender_id));
               }
            }
            return (
              <div
                key={c.sender_id}
                className={`conv-item ${isSystem ? 'system-conv' : ''}`}
                onClick={() => openChat(c.sender_id)}
                style={
                  isSystem ? { borderLeft: '4px solid var(--primary)', background: 'var(--bg-surface-2)' }
                  : isActionReq ? { borderLeft: '4px solid var(--red)', background: 'rgba(239, 68, 68, 0.04)' }
                  : undefined
                }
              >
                <div
                  className="conv-avatar"
                  style={isSystem
                    ? { background: 'rgba(139, 92, 246, 0.15)', color: 'var(--primary)' }
                    : isActionReq 
                    ? { background: 'var(--red)', color: '#fff' }
                    : { background: hashAvatarColor(c.sender_id) }
                  }
                >
                  {isSystem ? <Bot size={24} /> : isActionReq ? <AlertTriangle size={24} /> : (
                    c.profile_data?.profile_pic_url ? (
                      <img 
                        src={c.profile_data.profile_pic_url} 
                        alt="Profile" 
                        style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      c.profile_data?.first_name ? c.profile_data.first_name.charAt(0).toUpperCase() : c.sender_id.charAt(0).toUpperCase()
                    )
                  )}
                </div>
                <div className="conv-info">
                  <div className="conv-name" style={isSystem ? { fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' } : undefined}>
                    {isSystem ? (
                      <>
                        {t('systemTitle')}
                        <span style={{ fontSize: '0.65rem', background: 'var(--primary)', color: '#fff', padding: '1px 5px', borderRadius: '4px', fontWeight: 600 }}>{t('pinned')}</span>
                      </>
                    ) : (
                      c.profile_data?.first_name ? (
                        <>
                          {c.profile_data.first_name} {c.profile_data.username ? <span style={{ opacity: 0.6, fontSize: '0.85em', fontWeight: 'normal' }}>@{c.profile_data.username}</span> : ''}
                        </>
                      ) : `${t('userPrefix')} ${c.sender_id}`
                    )}
                  </div>
                  <div className="conv-preview" style={{ display: 'flex', alignItems: 'center', whiteSpace: 'nowrap', maxWidth: '200px' }}>
                    {isSystem ? (
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {c.last_message || t('platformMessages')}
                      </span>
                    ) : (
                      <>
                        {isActionReq ? (
                          <span style={{ color: 'var(--red)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--red)' }} /> {t('actionNeeded')}
                          </span>
                        ) : c.last_sender_type === 'bot' ? (
                          <span style={{ opacity: 0.7, display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 4, flexShrink: 0 }}>
                            {c.last_reply_source === 'ai' ? (
                              <><Bot size={13} /> {t('bot')}:</>
                            ) : (
                              <><User size={13} /> {t('you')}:</>
                            )}
                          </span>
                        ) : null}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', color: isActionReq ? 'var(--red)' : undefined, fontWeight: isActionReq ? 500 : undefined }}>
                          {previewText || t('messagesCount', { count: c.message_count })}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="conv-right">
                  <span className="conv-time">{formatDate(c.last_message_at)}</span>
                  {!isSystem && Number(c.unread_count) > 0 && (
                    <span className="conv-badge" style={{ background: 'var(--red)' }}>{c.unread_count}</span>
                  )}
                </div>
              </div>
            );
          });
        })()}
      </div>

      {/* Full-screen chat window */}
      {activeSender && (
        <div className="chat-window-view">
          <div className="chat-header">
            <button className="chat-back-btn" onClick={closeChat}>
              ‹
            </button>
            {(() => {
              const activeConv = conversations.find(c => String(c.sender_id) === String(activeSender));
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {activeSender !== 'system' && activeConv?.profile_data?.profile_pic_url && (
                    <img 
                      src={activeConv.profile_data.profile_pic_url} 
                      alt="Profile" 
                      style={{ width: '36px', height: '36px', borderRadius: '50%', objectFit: 'cover' }}
                    />
                  )}
                  <div className="chat-header-info">
                    <div className="chat-header-name">
                      {activeSender === 'system' ? `${t('systemTitle')}` : (
                        activeConv?.profile_data?.first_name ? (
                          <>
                            {activeConv.profile_data.first_name} {activeConv.profile_data.username ? <span style={{ opacity: 0.6, fontSize: '0.85em', fontWeight: 'normal' }}>@{activeConv.profile_data.username}</span> : ''}
                          </>
                        ) : `${t('userPrefix')} ${activeSender}`
                      )}
                    </div>
                    <div className="chat-header-status" style={{ 
                      color: activeSender === 'system' ? 'var(--text-muted)' : (isTakeoverMode ? '#f59e0b' : '#10b981'),
                      fontWeight: isTakeoverMode ? 600 : 400
                    }}>
                      ● {activeSender === 'system' ? t('active') : (isTakeoverMode ? t('adminHandling') : t('aiHandling'))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="chat-messages" ref={chatMessagesRef} onScroll={handleScroll}>
            {loadingMore && (
              <div className="loading-row" style={{ padding: '8px 0', fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 8, justifyContent: 'center', alignItems: 'center' }}>
                <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2, marginRight: 0 }} />
                {tc('loading')}
              </div>
            )}
            {loadingMsgs ? (
              <div className="loading-row"><div className="spinner" /></div>
            ) : (
              (() => {
                let lastDate = '';
                return messages.map(m => {
                  const msgDate = formatDate(m.sent_date);
                  const showDate = msgDate !== lastDate;
                  lastDate = msgDate;
                  const isSystemMsg = m.sender_id === 'system';
                  
                  if (isSystemMsg) {
                    const isApproved = m.message.toLowerCase().includes('approved');
                    return (
                      <React.Fragment key={m.id}>
                        {showDate && <div className="msg-date-sep">{msgDate}</div>}
                        <div className="message-bubble system" style={{
                          margin: '12px auto',
                          maxWidth: '85%',
                          background: isApproved ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                          border: isApproved ? '1px solid rgba(16, 185, 129, 0.2)' : '1px solid rgba(239, 68, 68, 0.2)',
                          color: isApproved ? '#10b981' : '#ef4444',
                          padding: '10px 14px',
                          borderRadius: '12px',
                          fontSize: '0.82rem',
                          textAlign: 'center',
                          lineHeight: '1.4',
                          boxShadow: 'none'
                        }}>
                          <div style={{ fontWeight: 600, marginBottom: '2px' }}>
                            {isApproved ? t('systemNotification') : t('systemAlert')}
                          </div>
                          <div>{m.message}</div>
                          <div style={{ fontSize: '0.68rem', opacity: 0.7, marginTop: '4px' }}>{formatTime(m.sent_date)}</div>
                        </div>
                      </React.Fragment>
                    );
                  }

                  const isUser = m.sender_type === 'user';
                  const isAdminReply = m.reply_source === 'admin';
                  
                  const isActionMsg = m.message?.startsWith('[ACTION_REQUIRED:');

                  return (
                    <React.Fragment key={m.id}>
                      {showDate && <div className="msg-date-sep">{msgDate}</div>}
                      {isActionMsg ? (
                        <div style={{ textAlign: 'center', margin: '8px 0' }}>
                          <span style={{ background: 'var(--bg-surface-2)', color: 'var(--text-muted)', fontSize: '0.7rem', padding: '4px 10px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            {t('actionAiRequested')}
                          </span>
                        </div>
                      ) : (
                        <div className={`message-bubble ${isUser ? 'user' : (isAdminReply ? 'admin' : 'bot')}`}>
                          {!isUser && isAdminReply && (
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: '4px', color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              {t('adminLabel')}
                            </div>
                          )}
                          <div className="msg-inner">
                            {m.message?.startsWith('[PHOTO:') ? (
                              <img 
                                src={m.message.match(/\[PHOTO:(.+?)\]/)?.[1] || ''} 
                                alt="User Photo" 
                                style={{ maxWidth: '100%', borderRadius: '8px', marginTop: '4px' }} 
                              />
                            ) : (
                              m.message
                            )}
                          </div>
                          <div className="message-time">{formatTime(m.sent_date)}</div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                });
              })()
            )}
            <div ref={messagesEndRef} />
          </div>

          {activeSender === 'system' ? (
            <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem', borderTop: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
              {t('systemReadOnly')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', width: '100%', borderTop: '1px solid var(--border)', background: 'var(--bg-surface)' }}>
              
              {/* Dynamic Action Banner */}
              {(() => {
                if (isTakeoverMode) return null;
                
                // Use ActionRequests as the source of truth for the active chat
                const activeAction = actionRequests.find(a => String(a.sender_id) === String(activeSender));
                if (!activeAction) return null;
                
                const actionType = activeAction.action_type;
                const actionSummary = activeAction.summary;
                
                const handleActionApprove = async () => {
                   try {
                      await resolveActionRequest(activeAction.id);
                      setActionRequests(prev => prev.filter(a => a.id !== activeAction.id));
                   } catch(e) {
                      console.error('Failed to resolve action:', e);
                   }
                   
                   let template = '';
                   if (actionType === 'checkout_req') template = 'မင်္ဂလာပါ။ ဘေလ်ရှင်းဖို့ အဆင်သင့်ဖြစ်ပါပြီ။ ငွေလွှဲပြေစာလေး confirm လုပ်ပေးဖို့ ဒီကိုပို့ပေးပါ။';
                   else if (actionType === 'order_req') template = 'လူကြီးမင်းမှာယူထားတဲ့ ပစ္စည်းတွေရပါပြီ။ ငွေလွှဲဖို့ KBZ Pay: 09 123456789 (နာမည်) သို့လွှဲနိုင်ပါတယ်။';
                   else if (actionType === 'discount_req') template = '၁၀% လျှော့စျေးကုဒ် လျှောက်ထားမှုကို ခွင့်ပြုပါတယ်။';
                   else template = 'မင်္ဂလာပါခင်ဗျာ။ Admin ပါ။ ဘာများအကူအညီလိုပါသလဲခင်ဗျာ။';
                   
                   setReplyText(template);
                   handleToggleTakeover(true);
                   inputRef.current?.focus();
                };
                
                return (
                  <div style={{
                    padding: '12px 16px', background: 'var(--bg-surface)', borderBottom: '1px solid var(--border)',
                    boxShadow: '0 -4px 12px rgba(0,0,0,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12
                  }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--red)', textTransform: 'uppercase', marginBottom: 2 }}>
                        ⚠️ {t('actionTitle')}
                      </div>
                      <div style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 500 }}>
                        {actionSummary}
                      </div>
                    </div>
                    <button 
                      onClick={handleActionApprove}
                      style={{
                        padding: '8px 16px', background: 'var(--red)', color: 'white', border: 'none',
                        borderRadius: '6px', fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap'
                      }}
                    >
                      {t('actionApproveHandle')}
                    </button>
                  </div>
                );
              })()}

              {/* Sticky Status Banner for Admin Mode */}
              {isTakeoverMode && (
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '10px 16px', background: 'rgba(245, 158, 11, 0.1)',
                  borderBottom: '1px solid rgba(245, 158, 11, 0.2)',
                  color: '#d97706', fontSize: '0.82rem', fontWeight: 500
                }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div className="spinner" style={{ width: 8, height: 8, borderWidth: 2, marginRight: 0, borderColor: '#d97706', borderRightColor: 'transparent', animationDuration: '2s' }} />
                    {t('controllingNotice')}
                  </span>
                  <button 
                    onClick={() => handleToggleTakeover(false)}
                    disabled={togglingTakeover}
                    style={{
                      background: 'rgba(245, 158, 11, 0.15)', border: '1px solid rgba(245, 158, 11, 0.3)', color: '#d97706',
                      padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600,
                      opacity: togglingTakeover ? 0.5 : 1, transition: 'all 0.2s'
                    }}
                  >
                    {t('releaseToAi')}
                  </button>
                </div>
              )}

              {/* Chat Input Area */}
              {!isTakeoverMode ? (
                <div style={{ padding: '16px', display: 'flex', justifyContent: 'center' }}>
                  <button 
                    onClick={() => handleToggleTakeover(true)}
                    disabled={togglingTakeover}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '12px 24px', background: 'var(--primary)', color: '#fff',
                      border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600,
                      fontSize: '0.9rem',
                      transition: 'opacity 0.2s', opacity: togglingTakeover ? 0.7 : 1
                    }}
                  >
                    {togglingTakeover ? tc('loading') : t('replyByAdminBtn')}
                  </button>
                </div>
              ) : (
                <div className="chat-input-area" style={{ position: 'relative', borderTop: 'none', padding: '12px 16px' }}>
                  <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                    <input
                      ref={inputRef}
                      className="chat-input-field"
                      type="text"
                      placeholder={t('replyPlaceholder')}
                      value={replyText}
                      onChange={e => setReplyText(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSend()}
                      disabled={sendingReply}
                    />
                    <button
                      className="chat-send-btn"
                      onClick={handleSend}
                      disabled={sendingReply || !replyText.trim()}
                    >
                      {sendingReply ? '·' : '↑'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

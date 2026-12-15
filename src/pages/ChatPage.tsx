import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { cloudinaryService } from '../services';
import {
  CLOUDINARY_IMAGE_ACCEPT,
  createLocalPreviewUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  validateCloudinaryImageFile
} from '../utils/cloudinaryMedia';
import { buildMemberProfilePath } from '../utils/memberProfile';
import { useUserProfilesMap } from '../hooks/useUserProfilesMap';
import { resolveNameByUid, resolveUserDisplayName } from '../utils/userDisplayName';
import { Header } from '../components/common/Header';
import { BottomNav } from '../components/common/BottomNav';
import { BackButton } from '../components/common/BackButton';
import { UserAvatar } from '../components/common/UserAvatar';
import { ImageLightboxModal } from '../components/common/ImageLightboxModal';
import {
  AlertTriangle,
  Hash,
  ImagePlus,
  Send,
  ShieldAlert,
  Sparkles,
  X
} from 'lucide-react';

export const ChatPage: React.FC = () => {
  const navigate = useNavigate();
  const { chatMessages, sendChatMessage, currentUser, activeChannel, setActiveChannel } = useApp();
  const [inputText, setInputText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const channels = [
    { id: 'general', name: 'general-campus', description: 'General announcements and discussions' },
    { id: 'idea-lab', name: 'aicte-idea-lab', description: 'Hardware makers, 3D printing & IoT projects' },
    { id: 'cse-3rd', name: 'cse-3rd-year', description: 'CSE Section A & B timetable sync' }
  ];

  const filteredMessages = chatMessages.filter(
    m => m.channelId === activeChannel || (!m.channelId && activeChannel === 'general')
  );
  const profilesMap = useUserProfilesMap(filteredMessages.map(m => m.senderId));
  const currentDisplayName = resolveUserDisplayName(currentUser, 'User');

  const isMessagingRestricted = Boolean(
    currentUser.restrictions?.messagingRestricted ||
      currentUser.accountStatus === 'deactivated' ||
      currentUser.isDisabled
  );

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [filteredMessages.length, activeChannel]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        revokeLocalPreviewUrl(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const clearPendingAttachment = () => {
    if (previewUrlRef.current) {
      revokeLocalPreviewUrl(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPendingAttachment(null);
  };

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadingImage || sending) return;

    const validationError = validateCloudinaryImageFile(file);
    if (validationError) {
      setSendError(validationError);
      return;
    }

    setSendError('');
    if (previewUrlRef.current) {
      revokeLocalPreviewUrl(previewUrlRef.current);
    }
    const previewUrl = createLocalPreviewUrl(file);
    previewUrlRef.current = previewUrl;
    setPendingAttachment({ file, previewUrl });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || uploadingImage || isMessagingRestricted) return;
    if (!inputText.trim() && !pendingAttachment) return;

    setSendError('');
    setSending(true);
    let imageUrl = '';
    let imagePublicId = '';

    try {
      if (pendingAttachment) {
        setUploadingImage(true);
        setUploadProgress(0);
        const result = await cloudinaryService.uploadImage(pendingAttachment.file, {
          folder: `channels/${activeChannel}/chat`,
          fileName: pendingAttachment.file.name,
          onProgress: pct => setUploadProgress(pct)
        });
        imageUrl = result.secureUrl;
        imagePublicId = result.publicId;
        setUploadingImage(false);
        setUploadProgress(null);
      }

      await sendChatMessage(inputText, activeChannel, {
        ...(imageUrl ? { imageUrl, imagePublicId } : {}),
        channelType: 'campus'
      });

      setInputText('');
      clearPendingAttachment();
    } catch (err: any) {
      setSendError(err?.message || 'Unable to send message. Please try again.');
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f7fc] pb-20 md:pb-12 flex flex-col">
      <Header />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 flex flex-col space-y-4">
        <div className="self-start">
          <BackButton />
        </div>
        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 flex-1 flex flex-col md:flex-row overflow-hidden min-h-[600px]">
          {/* Sidebar Channels */}
          <div className="w-full md:w-80 bg-slate-50/80 border-r border-slate-200/80 p-4 sm:p-6 flex flex-col gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold uppercase tracking-wider text-[10px]">
                  Real-Time Sync
                </span>
              </div>
              <h2 className="text-xl font-black text-slate-900 mt-1">Campus Channels</h2>
              <p className="text-xs text-slate-500">Collaborate with peers instantly.</p>
            </div>

            <div className="space-y-2 flex-1">
              {channels.map(ch => {
                const isActive = activeChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveChannel(ch.id)}
                    className={`w-full text-left p-3.5 rounded-2xl transition-all flex flex-col gap-1 cursor-pointer ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      <Hash className={`w-4 h-4 ${isActive ? 'text-indigo-200' : 'text-slate-400'}`} />
                      <span>{ch.name}</span>
                    </div>
                    <p className={`text-xs line-clamp-1 ${isActive ? 'text-indigo-100' : 'text-slate-500'}`}>
                      {ch.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-100 text-xs text-indigo-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-indigo-600" /> Active User
              </div>
              <p className="text-slate-600 truncate">
                Logged in as <span className="font-bold text-indigo-700">{currentDisplayName}</span>
              </p>
            </div>
          </div>

          {/* Chat Main Window */}
          <div className="flex-1 flex flex-col bg-white">
            {/* Chat Header */}
            <div className="p-4 sm:p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                  <Hash className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">#{activeChannel}-campus</h3>
                  <p className="text-xs text-slate-500">Saveetha Engineering College &amp; AICTE Idea Lab</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-emerald-600 font-semibold bg-emerald-50 px-3 py-1.5 rounded-full">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Live Connected</span>
              </div>
            </div>

            {/* Messages Feed */}
            <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 max-h-[480px]">
              {filteredMessages.length === 0 ? (
                <div className="text-center py-14 text-xs sm:text-sm text-slate-400 font-semibold">
                  No messages in #{activeChannel} yet. Start the conversation or share a photo below.
                </div>
              ) : (
                filteredMessages.map(msg => {
                  const isMe = msg.senderId === currentUser.id;
                  const safeImg =
                    msg.imageUrl && isSafeImageUrl(msg.imageUrl) && !brokenImageIds[msg.id]
                      ? msg.imageUrl
                      : null;
                  const senderProfilePath = msg.senderId
                    ? buildMemberProfilePath(msg.senderId, { from: '/chat' })
                    : '';
                  const senderDisplayName = resolveNameByUid(
                    msg.senderId,
                    profilesMap,
                    msg.senderName,
                    'User'
                  );

                  return (
                    <div key={msg.id} className={`flex items-start gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                      {senderProfilePath ? (
                        <button
                          type="button"
                          onClick={() => navigate(senderProfilePath)}
                          aria-label={`View profile of ${senderDisplayName}`}
                          className="shrink-0 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          <UserAvatar
                            src={msg.senderAvatar}
                            name={senderDisplayName}
                            className="w-10 h-10 shrink-0 hover:opacity-90 transition-opacity"
                            roundedClassName="rounded-xl"
                          />
                        </button>
                      ) : (
                        <UserAvatar
                          src={msg.senderAvatar}
                          name={senderDisplayName}
                          className="w-10 h-10 shrink-0"
                          roundedClassName="rounded-xl"
                        />
                      )}
                      <div className={`space-y-1 max-w-md ${isMe ? 'items-end flex flex-col' : ''}`}>
                        <div className={`flex items-center gap-2 text-xs ${isMe ? 'justify-end' : ''}`}>
                          {senderProfilePath ? (
                            <button
                              type="button"
                              onClick={() => navigate(senderProfilePath)}
                              className="font-bold text-slate-900 hover:text-indigo-600 transition-colors cursor-pointer"
                            >
                              {senderDisplayName}
                            </button>
                          ) : (
                            <span className="font-bold text-slate-900">{senderDisplayName}</span>
                          )}
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-[10px] font-bold text-indigo-600 uppercase">
                            {msg.senderRole}
                          </span>
                          <span className="text-slate-400 text-[10px]">{msg.timestamp}</span>
                        </div>
                        <div
                          className={`p-4 rounded-2xl text-xs sm:text-sm leading-relaxed space-y-2 ${
                            isMe
                              ? 'bg-indigo-600 text-white rounded-tr-xs shadow-md shadow-indigo-500/20'
                              : 'bg-slate-100 text-slate-800 rounded-tl-xs'
                          }`}
                        >
                          {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                          {safeImg ? (
                            <button
                              type="button"
                              onClick={() => setLightboxImage(safeImg)}
                              className="block rounded-xl overflow-hidden border border-black/10 cursor-pointer hover:opacity-95 transition-opacity"
                            >
                              <img
                                src={optimizeCloudinaryImageUrl(safeImg)}
                                alt="Chat attachment"
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setBrokenImageIds(prev => ({ ...prev, [msg.id]: true }))
                                }
                                className="max-h-56 w-auto object-cover rounded-xl"
                              />
                            </button>
                          ) : msg.imageUrl && brokenImageIds[msg.id] ? (
                            <p className="text-[11px] opacity-80 italic">Attachment unavailable</p>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={feedEndRef} />
            </div>

            {isMessagingRestricted && (
              <div className="mx-4 sm:mx-6 mt-2 p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  Messaging is currently restricted for your account.
                  {currentUser.restrictions?.restrictionReason
                    ? ` Reason: ${currentUser.restrictions.restrictionReason}`
                    : ' Contact an administrator for assistance.'}
                </span>
              </div>
            )}

            {sendError && (
              <div className="mx-4 sm:mx-6 mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{sendError}</span>
              </div>
            )}

            {pendingAttachment && (
              <div className="mx-4 sm:mx-6 mt-2 p-3 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={pendingAttachment.previewUrl}
                    alt="Selected attachment preview"
                    className="w-12 h-12 rounded-xl object-cover border border-white shadow-xs shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-indigo-950 truncate">
                      {pendingAttachment.file.name}
                    </div>
                    <div className="text-[11px] font-medium text-indigo-700">
                      Ready to upload &amp; send
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={sending || uploadingImage}
                  onClick={clearPendingAttachment}
                  className="p-1.5 rounded-lg bg-white text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer disabled:opacity-50"
                  aria-label="Remove attached image"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadingImage && (
              <div className="mx-4 sm:mx-6 mt-2 space-y-1">
                <div className="text-[11px] font-bold text-indigo-700">
                  Uploading image to Cloudinary... {uploadProgress ?? 0}%
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-150"
                    style={{ width: `${uploadProgress ?? 10}%` }}
                  />
                </div>
              </div>
            )}

            {/* Input Bar */}
            <form onSubmit={handleSend} className="p-4 sm:p-6 border-t border-slate-100 flex items-center gap-2.5 bg-white">
              <input
                ref={fileInputRef}
                type="file"
                accept={CLOUDINARY_IMAGE_ACCEPT}
                onChange={handleImagePick}
                className="hidden"
              />
              <button
                type="button"
                disabled={isMessagingRestricted || uploadingImage || sending}
                onClick={() => fileInputRef.current?.click()}
                title="Attach image (JPEG, PNG, WebP up to 5 MB)"
                aria-label="Attach image to campus message"
                className="p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-40"
              >
                <ImagePlus className="w-5 h-5" />
              </button>

              <input
                type="text"
                disabled={isMessagingRestricted || sending}
                placeholder={
                  isMessagingRestricted
                    ? 'Messaging disabled by administrator'
                    : `Message #${activeChannel}...`
                }
                value={inputText}
                onChange={e => setInputText(e.target.value)}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl py-3.5 px-4 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60 disabled:cursor-not-allowed"
              />
              <button
                type="submit"
                disabled={
                  isMessagingRestricted ||
                  sending ||
                  uploadingImage ||
                  (!inputText.trim() && !pendingAttachment)
                }
                className="p-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold shadow-lg shadow-indigo-500/25 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
      </main>

      <ImageLightboxModal
        imageUrl={lightboxImage}
        alt="Campus chat image attachment"
        onClose={() => setLightboxImage(null)}
      />

      <BottomNav />
    </div>
  );
};

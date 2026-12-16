import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ImagePlus,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  X
} from 'lucide-react';
import { ChatMessage, GroupTeam, User } from '../../types';
import { auth } from '../../lib/firebase';
import { chatService, cloudinaryService } from '../../services';
import {
  CLOUDINARY_IMAGE_ACCEPT,
  computeChatMessageType,
  createLocalPreviewUrl,
  isSafeImageUrl,
  optimizeCloudinaryImageUrl,
  revokeLocalPreviewUrl,
  validateCloudinaryImageFile
} from '../../utils/cloudinaryMedia';
import { buildMemberProfilePath } from '../../utils/memberProfile';
import { useUserProfilesMap } from '../../hooks/useUserProfilesMap';
import { resolveNameByUid, resolveUserDisplayName } from '../../utils/userDisplayName';
import { UserAvatar } from '../common/UserAvatar';
import { ImageLightboxModal } from '../common/ImageLightboxModal';

interface GroupDiscussionTabProps {
  group: GroupTeam;
  deskId: string;
  currentUser: User;
  isGroupActive: boolean;
  isGroupMember: boolean;
}

export const GroupDiscussionTab: React.FC<GroupDiscussionTabProps> = ({
  group,
  deskId,
  currentUser,
  isGroupActive,
  isGroupMember
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const activeUid = auth.currentUser?.uid || currentUser.id;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  const [msgInput, setMsgInput] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [sendError, setSendError] = useState('');
  const [sending, setSending] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [brokenImageIds, setBrokenImageIds] = useState<Record<string, boolean>>({});

  const senderUids = useMemo(() => messages.map(m => m.senderId), [messages]);
  const profilesMap = useUserProfilesMap(senderUids);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isMessagingRestricted = Boolean(
    currentUser.restrictions?.messagingRestricted ||
      currentUser.accountStatus === 'deactivated' ||
      currentUser.isDisabled
  );

  useEffect(() => {
    if (!group.id || !isGroupMember) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const unsub = chatService.subscribeToGroupMessages(
      group.id,
      list => {
        setMessages(list);
        setLoading(false);
      },
      err => {
        setError(err?.message || 'Unable to connect to real-time team discussion.');
        setLoading(false);
      }
    );

    return () => unsub();
  }, [group.id, isGroupMember, retryNonce]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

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
    if (sending || uploadingImage) return;
    if (!isGroupMember || !isGroupActive || isMessagingRestricted) return;
    if (!msgInput.trim() && !pendingAttachment) return;

    setSendError('');
    setSending(true);
    let imageUrl = '';
    let imagePublicId = '';

    try {
      if (pendingAttachment) {
        setUploadingImage(true);
        setUploadProgress(0);
        const result = await cloudinaryService.uploadImage(pendingAttachment.file, {
          folder: `groups/${group.id}/chat`,
          fileName: pendingAttachment.file.name,
          onProgress: pct => setUploadProgress(pct)
        });
        imageUrl = result.secureUrl;
        imagePublicId = result.publicId;
        setUploadingImage(false);
        setUploadProgress(null);
      }

      await chatService.sendMessage({
        senderId: activeUid,
        senderName: resolveUserDisplayName(currentUser, 'User'),
        senderAvatar: currentUser.avatar || '',
        senderRole: currentUser.role || 'student',
        content: msgInput.trim(),
        ...(imageUrl ? { imageUrl, imagePublicId } : {}),
        messageType: computeChatMessageType(msgInput, imageUrl),
        groupId: group.id,
        deskId,
        channelType: 'group'
      });

      setMsgInput('');
      clearPendingAttachment();
    } catch (err: any) {
      setSendError(err?.message || 'Failed to send team message.');
    } finally {
      setUploadingImage(false);
      setUploadProgress(null);
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-[24px] p-5 sm:p-8 shadow-sm border border-slate-200/80 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h3 className="text-lg font-black text-[#101B45]">Team Discussion</h3>
          <p className="text-xs text-slate-500 font-medium">
            Private real-time chat scoped exclusively to {group.name} members.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>Group Channel</span>
        </span>
      </div>

      {!isGroupMember ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
          <h4 className="text-sm font-extrabold text-slate-800">Group Membership Required</h4>
          <p className="text-xs text-slate-500">
            Join this group or ask the Group Leader to add you to view and participate in team discussions.
          </p>
        </div>
      ) : loading ? (
        <div className="space-y-3 py-4" aria-busy="true">
          <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-16 rounded-2xl bg-slate-100 animate-pulse" />
        </div>
      ) : error ? (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setRetryNonce(n => n + 1)}
            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      ) : (
        <div className="space-y-3 max-h-[420px] overflow-y-auto p-4 rounded-2xl bg-slate-50 border border-slate-100">
          {messages.length === 0 ? (
            <div className="text-center py-10 space-y-1.5">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs sm:text-sm font-bold text-slate-700">No team messages yet</p>
              <p className="text-xs text-slate-500">
                Start the conversation or share a prototype snapshot below.
              </p>
            </div>
          ) : (
            messages.map(msg => {
              const isMe = msg.senderId === activeUid;
              const senderDisplayName = resolveNameByUid(
                msg.senderId,
                profilesMap,
                msg.senderName,
                'User'
              );
              const safeImg =
                msg.imageUrl && isSafeImageUrl(msg.imageUrl) && !brokenImageIds[msg.id]
                  ? msg.imageUrl
                  : null;
              const senderProfilePath = msg.senderId
                ? buildMemberProfilePath(msg.senderId, {
                    deskId,
                    groupId: group.id,
                    from: location.pathname
                  })
                : null;
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
                >
                  {senderProfilePath ? (
                    <button
                      type="button"
                      onClick={() => navigate(senderProfilePath)}
                      aria-label={`View profile of ${senderDisplayName}`}
                      className="shrink-0 rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <UserAvatar
                        src={msg.senderAvatar}
                        name={senderDisplayName}
                        className="w-9 h-9 shrink-0 hover:opacity-90 transition-opacity"
                        roundedClassName="rounded-xl"
                      />
                    </button>
                  ) : (
                    <UserAvatar
                      src={msg.senderAvatar}
                      name={senderDisplayName}
                      className="w-9 h-9 shrink-0"
                      roundedClassName="rounded-xl"
                    />
                  )}
                  <div className={`max-w-[80%] sm:max-w-md space-y-1 ${isMe ? 'items-end flex flex-col' : ''}`}>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {senderProfilePath ? (
                        <button
                          type="button"
                          onClick={() => navigate(senderProfilePath)}
                          className="font-extrabold text-slate-900 hover:text-[#2563EB] cursor-pointer transition-colors"
                        >
                          {senderDisplayName}
                        </button>
                      ) : (
                        <span className="font-extrabold text-slate-900">{senderDisplayName}</span>
                      )}
                      <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9px] font-extrabold text-blue-700 uppercase">
                        {msg.senderRole}
                      </span>
                      <span className="text-[10px] text-slate-400">{msg.timestamp}</span>
                    </div>

                    <div
                      className={`p-3.5 rounded-2xl text-xs sm:text-sm leading-relaxed space-y-2 ${
                        isMe
                          ? 'bg-[#2563EB] text-white rounded-tr-xs shadow-sm'
                          : 'bg-white text-slate-800 border border-slate-200/70 rounded-tl-xs shadow-2xs'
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
                            alt="Team attachment"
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
                        <p className="text-[11px] opacity-80 italic">
                          Attachment image unavailable
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={feedEndRef} />
        </div>
      )}

      {isMessagingRestricted && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          <span>Messaging is currently restricted for your account.</span>
        </div>
      )}

      {!isGroupActive && isGroupMember && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
          {group.groupStatus === 'pending'
            ? 'Team chat will unlock once an administrator approves this group.'
            : 'This group is archived or suspended. New messages cannot be sent.'}
        </div>
      )}

      {sendError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{sendError}</span>
        </div>
      )}

      {pendingAttachment && (
        <div className="p-3 rounded-2xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={pendingAttachment.previewUrl}
              alt="Selected attachment preview"
              className="w-14 h-14 rounded-xl object-cover border border-white shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-blue-900 truncate">
                {pendingAttachment.file.name}
              </div>
              <div className="text-[11px] font-medium text-blue-700">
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
        <div className="space-y-1">
          <div className="text-[11px] font-bold text-blue-700">
            Uploading image to Cloudinary... {uploadProgress ?? 0}%
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-[#2563EB] transition-all duration-150"
              style={{ width: `${uploadProgress ?? 10}%` }}
            />
          </div>
        </div>
      )}

      {isGroupMember && (
        <form onSubmit={handleSend} className="box-border w-full min-w-0 max-w-full flex items-center gap-2 sm:gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept={CLOUDINARY_IMAGE_ACCEPT}
            onChange={handleImagePick}
            className="hidden"
          />
          <button
            type="button"
            disabled={!isGroupActive || isMessagingRestricted || uploadingImage || sending}
            onClick={() => fileInputRef.current?.click()}
            title="Attach image (JPEG, PNG, WebP up to 5 MB)"
            aria-label="Attach image to message"
            className="p-3 sm:p-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer disabled:opacity-40 shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={msgInput}
            onChange={e => setMsgInput(e.target.value)}
            disabled={!isGroupActive || isMessagingRestricted || sending}
            placeholder={
              !isGroupActive
                ? 'Messaging unavailable for this group status'
                : 'Message your team...'
            }
            className="min-w-0 flex-1 w-0 bg-slate-50 border border-slate-200 rounded-2xl py-3 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={
              !isGroupActive ||
              isMessagingRestricted ||
              sending ||
              uploadingImage ||
              (!msgInput.trim() && !pendingAttachment)
            }
            className="px-3.5 sm:px-5 py-3 sm:py-3.5 rounded-2xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs shadow-md shadow-blue-500/20 flex items-center gap-1.5 sm:gap-2 cursor-pointer disabled:opacity-40 shrink-0"
          >
            <span className="hidden min-[360px]:inline">
              {uploadingImage ? 'Uploading...' : sending ? 'Sending...' : 'Send'}
            </span>
            <span className="min-[360px]:hidden">
              {uploadingImage ? '...' : sending ? '...' : 'Send'}
            </span>
            <Send className="w-4 h-4 shrink-0" />
          </button>
        </form>
      )}

      <ImageLightboxModal
        imageUrl={lightboxImage}
        alt="Full resolution team attachment"
        onClose={() => setLightboxImage(null)}
      />
    </div>
  );
};

'use client';

import { useRef, useEffect, useState, useCallback } from 'react';

interface CallModalProps {
  call: any;
  onAccept: () => void;
  onDecline: () => void;
  onEnd: () => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  screenStream: MediaStream | null;
  isCallActive: boolean;
  callType: 'voice' | 'video' | null;
  isScreenSharing: boolean;
  isScreenControlEnabled: boolean;
  isRemoteControlling: boolean;
  remoteCursor: { x: number; y: number } | null;
  annotations: { color: string; points: { x: number; y: number }[] }[];
  isAnnotating: boolean;
  annotationColor: string;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onShareScreen: () => void;
  onStopScreenShare: () => void;
  onEnableScreenControl: () => void;
  onDisableScreenControl: () => void;
  onGrantRemoteControl: () => void;
  onRevokeRemoteControl: () => void;
  onMouseMove: (x: number, y: number) => void;
  onMouseClick: (x: number, y: number, button: number) => void;
  onKeyPress: (key: string) => void;
  onStartAnnotation: () => void;
  onStopAnnotation: () => void;
  onAddAnnotation: (points: { x: number; y: number }[]) => void;
  onClearAnnotations: () => void;
  onSetAnnotationColor: (color: string) => void;
}

export function CallModal({
  call,
  onAccept,
  onDecline,
  onEnd,
  localStream,
  remoteStream,
  screenStream,
  isCallActive,
  callType,
  isScreenSharing,
  isScreenControlEnabled,
  isRemoteControlling,
  remoteCursor,
  annotations,
  isAnnotating,
  annotationColor,
  onToggleAudio,
  onToggleVideo,
  onShareScreen,
  onStopScreenShare,
  onEnableScreenControl,
  onDisableScreenControl,
  onGrantRemoteControl,
  onRevokeRemoteControl,
  onMouseMove,
  onMouseClick,
  onKeyPress,
  onStartAnnotation,
  onStopAnnotation,
  onAddAnnotation,
  onClearAnnotations,
  onSetAnnotationColor,
}: CallModalProps) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const screenContainerRef = useRef<HTMLDivElement>(null);
  const [showControlPanel, setShowControlPanel] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentAnnotation, setCurrentAnnotation] = useState<{ x: number; y: number }[]>([]);

  const annotationColors = ['#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF'];

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    if (screenVideoRef.current && screenStream) {
      screenVideoRef.current.srcObject = screenStream;
    }
  }, [screenStream]);

  // Keyboard event handler for remote control
  useEffect(() => {
    if (!isScreenControlEnabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      onKeyPress(e.key);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isScreenControlEnabled, onKeyPress]);

  const handleScreenMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!screenContainerRef.current) return;
    const rect = screenContainerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    onMouseMove(x, y);

    if (isDrawing && isAnnotating) {
      setCurrentAnnotation((prev) => [...prev, { x: e.clientX - rect.left, y: e.clientY - rect.top }]);
    }
  }, [onMouseMove, isDrawing, isAnnotating]);

  const handleScreenClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!screenContainerRef.current || !isScreenControlEnabled) return;
    const rect = screenContainerRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    onMouseClick(x, y, e.button);
  }, [onMouseClick, isScreenControlEnabled]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isAnnotating) {
      setIsDrawing(true);
      setCurrentAnnotation([{ x: e.clientX, y: e.clientY }]);
    }
  }, [isAnnotating]);

  const handleMouseUp = useCallback(() => {
    if (isDrawing && currentAnnotation.length > 1) {
      onAddAnnotation(currentAnnotation);
    }
    setIsDrawing(false);
    setCurrentAnnotation([]);
  }, [isDrawing, currentAnnotation, onAddAnnotation]);

  const isVideoCall = callType === 'video';
  const showScreenShare = isScreenSharing || (remoteStream && isScreenSharing);

  return (
    <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-2xl p-6 w-full max-w-4xl text-center">
        {!isCallActive ? (
          // Incoming call
          <>
            <div className="w-24 h-24 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-full flex items-center justify-center mx-auto mb-6">
              <span className="text-4xl">
                {isVideoCall ? '📹' : '📞'}
              </span>
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">
              {call.caller_name || 'Unknown Caller'}
            </h2>
            <p className="text-gray-400 mb-8">
              {isVideoCall ? 'Video Call' : 'Voice Call'}
            </p>

            <div className="flex justify-center gap-4">
              <button
                onClick={onDecline}
                className="w-16 h-16 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-colors"
              >
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
                </svg>
              </button>
              <button
                onClick={onAccept}
                className="w-16 h-16 bg-green-500 hover:bg-green-600 rounded-full flex items-center justify-center transition-colors"
              >
                <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </button>
            </div>
          </>
        ) : (
          // Active call
          <>
            <div className="relative mb-6">
              {/* Screen Share View */}
              {showScreenShare ? (
                <div className="relative">
                  <div
                    ref={screenContainerRef}
                    className={`bg-gray-900 rounded-xl overflow-hidden aspect-video mb-4 relative ${
                      isScreenControlEnabled ? 'cursor-crosshair' : 'cursor-default'
                    }`}
                    onMouseMove={handleScreenMouseMove}
                    onClick={handleScreenClick}
                    onMouseDown={handleMouseDown}
                    onMouseUp={handleMouseUp}
                  >
                    <video
                      ref={screenVideoRef}
                      autoPlay
                      playsInline
                      className="w-full h-full object-contain"
                    />
                    
                    {/* Remote Cursor */}
                    {remoteCursor && (
                      <div
                        className="absolute w-6 h-6 pointer-events-none"
                        style={{
                          left: `${remoteCursor.x}%`,
                          top: `${remoteCursor.y}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                      >
                        <svg viewBox="0 0 24 24" className="w-6 h-6 text-red-500 drop-shadow-lg">
                          <path fill="currentColor" d="M5.5 3.21V20.8c0 .45.54.67.85.35l4.86-4.86a.5.5 0 0 1 .35-.15h6.87c.48 0 .72-.58.38-.92L6.35 2.86a.5.5 0 0 0-.85.35z" />
                        </svg>
                      </div>
                    )}

                    {/* Annotations Overlay */}
                    <svg className="absolute inset-0 w-full h-full pointer-events-none">
                      {annotations.map((annotation, i) => (
                        <polyline
                          key={i}
                          points={annotation.points.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke={annotation.color}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      ))}
                      {isDrawing && currentAnnotation.length > 1 && (
                        <polyline
                          points={currentAnnotation.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill="none"
                          stroke={annotationColor}
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity="0.7"
                        />
                      )}
                    </svg>
                  </div>

                  {/* Screen Control Panel */}
                  <div className="absolute top-2 right-2 bg-gray-800/90 rounded-lg p-2 flex items-center gap-2">
                    <button
                      onClick={() => setShowControlPanel(!showControlPanel)}
                      className="p-2 text-gray-400 hover:text-white hover:bg-gray-700 rounded-lg transition-colors"
                      title="Control Panel"
                    >
                      ⚙️
                    </button>
                    {isScreenControlEnabled ? (
                      <button
                        onClick={onDisableScreenControl}
                        className="p-2 text-red-400 hover:bg-red-500/20 rounded-lg transition-colors"
                        title="Disable Remote Control"
                      >
                        🔒
                      </button>
                    ) : (
                      <button
                        onClick={onEnableScreenControl}
                        className="p-2 text-green-400 hover:bg-green-500/20 rounded-lg transition-colors"
                        title="Enable Remote Control"
                      >
                        🔓
                      </button>
                    )}
                  </div>

                  {/* Control Panel Dropdown */}
                  {showControlPanel && (
                    <div className="absolute top-14 right-2 bg-gray-800 rounded-lg p-3 shadow-xl min-w-48">
                      <h4 className="text-white font-semibold mb-2 text-sm">Screen Control</h4>
                      
                      <div className="space-y-2">
                        <button
                          onClick={isScreenControlEnabled ? onDisableScreenControl : onEnableScreenControl}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
                            isScreenControlEnabled
                              ? 'bg-green-500/20 text-green-400'
                              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                          }`}
                        >
                          {isScreenControlEnabled ? '✅ Remote Control Enabled' : '🔓 Enable Remote Control'}
                        </button>

                        <button
                          onClick={isRemoteControlling ? onRevokeRemoteControl : onGrantRemoteControl}
                          className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
                            isRemoteControlling
                              ? 'bg-blue-500/20 text-blue-400'
                              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                          }`}
                        >
                          {isRemoteControlling ? '🖥️ You Have Control' : '🖱️ Request Control'}
                        </button>

                        <hr className="border-gray-600" />

                        <div className="px-3 py-2">
                          <p className="text-xs text-gray-400 mb-2">Annotation Tools</p>
                          <div className="flex gap-1 mb-2">
                            {annotationColors.map((color) => (
                              <button
                                key={color}
                                onClick={() => onSetAnnotationColor(color)}
                                className={`w-6 h-6 rounded-full border-2 ${
                                  annotationColor === color ? 'border-white' : 'border-transparent'
                                }`}
                                style={{ backgroundColor: color }}
                              />
                            ))}
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={isAnnotating ? onStopAnnotation : onStartAnnotation}
                              className={`px-3 py-1 rounded text-xs ${
                                isAnnotating
                                  ? 'bg-yellow-500 text-black'
                                  : 'bg-gray-600 text-white hover:bg-gray-500'
                              }`}
                            >
                              {isAnnotating ? '✏️ Drawing...' : '✏️ Annotate'}
                            </button>
                            <button
                              onClick={onClearAnnotations}
                              className="px-3 py-1 bg-gray-600 text-white rounded text-xs hover:bg-gray-500"
                            >
                              🗑️ Clear
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Video Call View */}
                  {isVideoCall ? (
                    <>
                      <div className="bg-gray-900 rounded-xl overflow-hidden aspect-video mb-4">
                        {remoteStream ? (
                          <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <div className="animate-pulse text-gray-500">Connecting...</div>
                          </div>
                        )}
                      </div>
                      {/* Local Video PIP */}
                      <div className="absolute bottom-4 right-4 w-32 h-24 bg-gray-800 rounded-lg overflow-hidden border-2 border-gray-600">
                        {localStream ? (
                          <video
                            ref={localVideoRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-500">
                            📷
                          </div>
                        )}
                      </div>
                    </>
                  ) : (
                    // Voice call
                    <div className="py-8">
                      <div className="w-32 h-32 bg-gradient-to-br from-green-500 to-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                        <span className="text-6xl">📞</span>
                      </div>
                      <p className="text-white text-xl font-semibold">Call in Progress</p>
                      <p className="text-gray-400 mt-2">Audio Connected</p>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Call Controls */}
            <div className="flex justify-center gap-3">
              <button
                onClick={onToggleAudio}
                className="w-12 h-12 bg-gray-700 hover:bg-gray-600 rounded-full flex items-center justify-center transition-colors"
                title="Toggle Audio"
              >
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                </svg>
              </button>

              {isVideoCall && (
                <button
                  onClick={onToggleVideo}
                  className="w-12 h-12 bg-gray-700 hover:bg-gray-600 rounded-full flex items-center justify-center transition-colors"
                  title="Toggle Video"
                >
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </button>
              )}

              {/* Screen Share Button */}
              {isScreenSharing ? (
                <button
                  onClick={onStopScreenShare}
                  className="w-12 h-12 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-colors"
                  title="Stop Screen Share"
                >
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              ) : (
                <button
                  onClick={onShareScreen}
                  className="w-12 h-12 bg-gray-700 hover:bg-gray-600 rounded-full flex items-center justify-center transition-colors"
                  title="Share Screen"
                >
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                </button>
              )}

              {/* Screen Control Toggle */}
              {isScreenSharing && (
                <button
                  onClick={isScreenControlEnabled ? onDisableScreenControl : onEnableScreenControl}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    isScreenControlEnabled
                      ? 'bg-green-500 hover:bg-green-600'
                      : 'bg-gray-700 hover:bg-gray-600'
                  }`}
                  title={isScreenControlEnabled ? 'Disable Remote Control' : 'Enable Remote Control'}
                >
                  <span className="text-xl">{isScreenControlEnabled ? '🔓' : '🔒'}</span>
                </button>
              )}

              {/* Annotation Button */}
              {isScreenSharing && (
                <button
                  onClick={isAnnotating ? onStopAnnotation : onStartAnnotation}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors ${
                    isAnnotating
                      ? 'bg-yellow-500 hover:bg-yellow-600'
                      : 'bg-gray-700 hover:bg-gray-600'
                  }`}
                  title={isAnnotating ? 'Stop Annotating' : 'Annotate Screen'}
                >
                  <span className="text-xl">✏️</span>
                </button>
              )}

              {/* End Call Button */}
              <button
                onClick={onEnd}
                className="w-12 h-12 bg-red-500 hover:bg-red-600 rounded-full flex items-center justify-center transition-colors"
                title="End Call"
              >
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 8l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M5 3a2 2 0 00-2 2v1c0 8.284 6.716 15 15 15h1a2 2 0 002-2v-3.28a1 1 0 00-.684-.948l-4.493-1.498a1 1 0 00-1.21.502l-1.13 2.257a11.042 11.042 0 01-5.516-5.517l2.257-1.128a1 1 0 00.502-1.21L9.228 3.683A1 1 0 008.279 3H5z" />
                </svg>
              </button>
            </div>

            {/* Status Indicators */}
            {(isScreenControlEnabled || isRemoteControlling) && (
              <div className="mt-4 flex justify-center gap-3">
                {isScreenControlEnabled && (
                  <span className="px-3 py-1 bg-green-500/20 text-green-400 rounded-full text-xs">
                    🔓 Remote Control Enabled
                  </span>
                )}
                {isRemoteControlling && (
                  <span className="px-3 py-1 bg-blue-500/20 text-blue-400 rounded-full text-xs">
                    🖥️ You Have Control
                  </span>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

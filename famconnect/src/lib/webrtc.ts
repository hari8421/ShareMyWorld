'use client';

import { useRef, useState, useCallback } from 'react';

interface UseWebRTCOptions {
  socket: any;
  userId: string;
}

interface ControlEvent {
  type: 'mouse' | 'keyboard' | 'annotation';
  action: string;
  x?: number;
  y?: number;
  key?: string;
  button?: number;
  color?: string;
  points?: { x: number; y: number }[];
}

export function useWebRTC({ socket, userId }: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callType, setCallType] = useState<'voice' | 'video' | null>(null);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isScreenControlEnabled, setIsScreenControlEnabled] = useState(false);
  const [isRemoteControlling, setIsRemoteControlling] = useState(false);
  const [remoteCursor, setRemoteCursor] = useState<{ x: number; y: number } | null>(null);
  const [annotations, setAnnotations] = useState<{ color: string; points: { x: number; y: number }[] }[]>([]);
  const [isAnnotating, setIsAnnotating] = useState(false);
  const [annotationColor, setAnnotationColor] = useState('#FF0000');

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const controlEnabledRef = useRef(false);

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('webrtc:ice-candidate', {
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
    };

    // Setup data channel for control events
    const dataChannel = pc.createDataChannel('control', {
      ordered: true,
    });

    dataChannel.onopen = () => {
      console.log('Data channel opened');
    };

    dataChannel.onmessage = (event) => {
      try {
        const data: ControlEvent = JSON.parse(event.data);
        handleControlEvent(data);
      } catch (e) {
        console.error('Error parsing control event:', e);
      }
    };

    dataChannelRef.current = dataChannel;

    // Also handle incoming data channels
    pc.ondatachannel = (event) => {
      const channel = event.channel;
      channel.onmessage = (e) => {
        try {
          const data: ControlEvent = JSON.parse(e.data);
          handleControlEvent(data);
        } catch (err) {
          console.error('Error parsing incoming control event:', err);
        }
      };
      dataChannelRef.current = channel;
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [socket]);

  const handleControlEvent = useCallback((event: ControlEvent) => {
    switch (event.type) {
      case 'mouse':
        if (event.action === 'move') {
          setRemoteCursor({ x: event.x || 0, y: event.y || 0 });
        } else if (event.action === 'click' && controlEnabledRef.current) {
          // Simulate click at position (for demo - real implementation would need native messaging)
          console.log('Remote click at:', event.x, event.y);
        }
        break;
      case 'keyboard':
        if (controlEnabledRef.current) {
          console.log('Remote keypress:', event.key);
        }
        break;
      case 'annotation':
        if (event.action === 'draw' && event.points) {
          setAnnotations((prev) => [
            ...prev,
            { color: event.color || '#FF0000', points: event.points! },
          ]);
        } else if (event.action === 'clear') {
          setAnnotations([]);
        }
        break;
    }
  }, []);

  const sendControlEvent = useCallback((event: ControlEvent) => {
    if (dataChannelRef.current && dataChannelRef.current.readyState === 'open') {
      dataChannelRef.current.send(JSON.stringify(event));
    }
  }, []);

  const startCall = useCallback(async (receiverId: string, type: 'voice' | 'video') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
      setLocalStream(stream);
      setCallType(type);

      const pc = createPeerConnection();
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      socket.emit('webrtc:offer', {
        offer,
        receiverId,
      });

      setIsCallActive(true);
    } catch (error) {
      console.error('Error starting call:', error);
    }
  }, [socket, createPeerConnection]);

  const answerCall = useCallback(async (offer: RTCSessionDescriptionInit, callerId: string, type: 'voice' | 'video') => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
      setLocalStream(stream);
      setCallType(type);

      const pc = createPeerConnection();
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('webrtc:answer', {
        answer,
        callerId,
      });

      setIsCallActive(true);
    } catch (error) {
      console.error('Error answering call:', error);
    }
  }, [socket, createPeerConnection]);

  const handleAnswer = useCallback(async (answer: RTCSessionDescriptionInit) => {
    if (peerConnectionRef.current) {
      await peerConnectionRef.current.setRemoteDescription(
        new RTCSessionDescription(answer)
      );
    }
  }, []);

  const handleIceCandidate = useCallback(async (candidate: RTCIceCandidateInit) => {
    if (peerConnectionRef.current) {
      await peerConnectionRef.current.addIceCandidate(
        new RTCIceCandidate(candidate)
      );
    }
  }, []);

  const endCall = useCallback(() => {
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
    }
    if (screenStream) {
      screenStream.getTracks().forEach((track) => track.stop());
    }

    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }

    setLocalStream(null);
    setRemoteStream(null);
    setScreenStream(null);
    setIsCallActive(false);
    setCallType(null);
    setIsScreenSharing(false);
    setIsScreenControlEnabled(false);
    setIsRemoteControlling(false);
    setRemoteCursor(null);
    setAnnotations([]);
    setIsAnnotating(false);
    peerConnectionRef.current = null;
    dataChannelRef.current = null;
  }, [localStream, screenStream]);

  const toggleAudio = useCallback(() => {
    if (localStream) {
      localStream.getAudioTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
    }
  }, [localStream]);

  const toggleVideo = useCallback(() => {
    if (localStream) {
      localStream.getVideoTracks().forEach((track) => {
        track.enabled = !track.enabled;
      });
    }
  }, [localStream]);

  const shareScreen = useCallback(async () => {
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      setScreenStream(screen);
      setIsScreenSharing(true);

      if (peerConnectionRef.current && localStream) {
        const videoTrack = screen.getVideoTracks()[0];
        const sender = peerConnectionRef.current
          .getSenders()
          .find((s) => s.track?.kind === 'video');

        if (sender) {
          sender.replaceTrack(videoTrack);
        }
      }

      // Handle screen share end
      screen.getVideoTracks()[0].onended = () => {
        setScreenStream(null);
        setIsScreenSharing(false);
        setIsScreenControlEnabled(false);
        if (peerConnectionRef.current && localStream) {
          const videoTrack = localStream.getVideoTracks()[0];
          const sender = peerConnectionRef.current
            .getSenders()
            .find((s) => s.track?.kind === 'video');
          if (sender && videoTrack) {
            sender.replaceTrack(videoTrack);
          }
        }
      };
    } catch (error) {
      console.error('Error sharing screen:', error);
    }
  }, [localStream]);

  const stopScreenShare = useCallback(() => {
    if (screenStream) {
      screenStream.getTracks().forEach((track) => track.stop());
      setScreenStream(null);
      setIsScreenSharing(false);
      setIsScreenControlEnabled(false);

      if (peerConnectionRef.current && localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        const sender = peerConnectionRef.current
          .getSenders()
          .find((s) => s.track?.kind === 'video');
        if (sender && videoTrack) {
          sender.replaceTrack(videoTrack);
        }
      }
    }
  }, [screenStream, localStream]);

  // Screen Control Methods
  const enableScreenControl = useCallback(() => {
    setIsScreenControlEnabled(true);
    controlEnabledRef.current = true;
    sendControlEvent({ type: 'mouse', action: 'control_enabled' });
  }, [sendControlEvent]);

  const disableScreenControl = useCallback(() => {
    setIsScreenControlEnabled(false);
    controlEnabledRef.current = false;
    setRemoteCursor(null);
    sendControlEvent({ type: 'mouse', action: 'control_disabled' });
  }, [sendControlEvent]);

  const grantRemoteControl = useCallback(() => {
    setIsRemoteControlling(true);
    sendControlEvent({ type: 'mouse', action: 'control_granted' });
  }, [sendControlEvent]);

  const revokeRemoteControl = useCallback(() => {
    setIsRemoteControlling(false);
    setRemoteCursor(null);
    sendControlEvent({ type: 'mouse', action: 'control_revoked' });
  }, [sendControlEvent]);

  // Remote mouse movement
  const sendMouseMove = useCallback((x: number, y: number) => {
    sendControlEvent({ type: 'mouse', action: 'move', x, y });
  }, [sendControlEvent]);

  const sendMouseClick = useCallback((x: number, y: number, button: number) => {
    sendControlEvent({ type: 'mouse', action: 'click', x, y, button });
  }, [sendControlEvent]);

  // Remote keyboard
  const sendKeyPress = useCallback((key: string) => {
    sendControlEvent({ type: 'keyboard', action: 'press', key });
  }, [sendControlEvent]);

  // Annotation Methods
  const startAnnotation = useCallback(() => {
    setIsAnnotating(true);
  }, []);

  const stopAnnotation = useCallback(() => {
    setIsAnnotating(false);
  }, []);

  const addAnnotation = useCallback((points: { x: number; y: number }[]) => {
    const newAnnotation = { color: annotationColor, points };
    setAnnotations((prev) => [...prev, newAnnotation]);
    sendControlEvent({
      type: 'annotation',
      action: 'draw',
      color: annotationColor,
      points,
    });
  }, [annotationColor, sendControlEvent]);

  const clearAnnotations = useCallback(() => {
    setAnnotations([]);
    sendControlEvent({ type: 'annotation', action: 'clear' });
  }, [sendControlEvent]);

  const setAnnotationColorFn = useCallback((color: string) => {
    setAnnotationColor(color);
  }, []);

  return {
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
    startCall,
    answerCall,
    handleAnswer,
    handleIceCandidate,
    endCall,
    toggleAudio,
    toggleVideo,
    shareScreen,
    stopScreenShare,
    enableScreenControl,
    disableScreenControl,
    grantRemoteControl,
    revokeRemoteControl,
    sendMouseMove,
    sendMouseClick,
    sendKeyPress,
    startAnnotation,
    stopAnnotation,
    addAnnotation,
    clearAnnotations,
    setAnnotationColor: setAnnotationColorFn,
  };
}

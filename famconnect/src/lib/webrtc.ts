'use client';

import { useRef, useState, useCallback } from 'react';

interface UseWebRTCOptions {
  socket: any;
  userId: string;
}

export function useWebRTC({ socket, userId }: UseWebRTCOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callType, setCallType] = useState<'voice' | 'video' | null>(null);

  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        // Send ICE candidate to remote peer
        socket.emit('webrtc:ice-candidate', {
          candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [socket]);

  const startCall = useCallback(async (receiverId: string, type: 'voice' | 'video') => {
    try {
      // Get local media stream
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
      setLocalStream(stream);
      setCallType(type);

      // Create peer connection
      const pc = createPeerConnection();

      // Add tracks to peer connection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      // Create offer
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      // Send offer to remote peer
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
      // Get local media stream
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      });
      setLocalStream(stream);
      setCallType(type);

      // Create peer connection
      const pc = createPeerConnection();

      // Add tracks to peer connection
      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      // Set remote description (offer)
      await pc.setRemoteDescription(new RTCSessionDescription(offer));

      // Create answer
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      // Send answer to caller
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
    // Stop all tracks
    if (localStream) {
      localStream.getTracks().forEach((track) => track.stop());
    }
    if (screenStream) {
      screenStream.getTracks().forEach((track) => track.stop());
    }

    // Close peer connection
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }

    // Reset state
    setLocalStream(null);
    setRemoteStream(null);
    setScreenStream(null);
    setIsCallActive(false);
    setCallType(null);
    peerConnectionRef.current = null;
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

      // Replace video track in peer connection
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
        // Restore original video track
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

      // Restore original video track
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

  return {
    localStream,
    remoteStream,
    screenStream,
    isCallActive,
    callType,
    startCall,
    answerCall,
    handleAnswer,
    handleIceCandidate,
    endCall,
    toggleAudio,
    toggleVideo,
    shareScreen,
    stopScreenShare,
  };
}

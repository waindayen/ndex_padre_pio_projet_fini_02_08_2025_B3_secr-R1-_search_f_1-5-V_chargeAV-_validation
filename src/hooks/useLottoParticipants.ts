import { useState, useEffect } from 'react';
import { collection, getDocs, query, orderBy, limit, startAfter, DocumentSnapshot, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { LottoService } from '../services/lotto';
import { useAuth } from '../contexts/AuthContext';
import type { LottoParticipation } from '../services/lotto/types';

export function useLottoParticipants() {
  const { currentUser } = useAuth();
  const [participants, setParticipants] = useState<LottoParticipation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [lastDoc, setLastDoc] = useState<DocumentSnapshot | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [scannedTicket, setScannedTicket] = useState<LottoParticipation | null>(null);
  
  const ITEMS_PER_PAGE = 10;

  const fetchParticipants = async (loadMore = false) => {
    try {
      if (loadMore) {
        setLoadingMore(true);
      } else {
        setLoading(true);
        setParticipants([]);
        setLastDoc(null);
        setHasMore(true);
      }
      setError(null);
      
      const participationsRef = collection(db, 'lotto_participations');
      let q = query(
        participationsRef, 
        orderBy('purchaseDate', 'desc'),
        limit(ITEMS_PER_PAGE)
      );
      
      // Si on charge plus de données, commencer après le dernier document
      if (loadMore && lastDoc) {
        q = query(
          participationsRef,
          orderBy('purchaseDate', 'desc'),
          startAfter(lastDoc),
          limit(ITEMS_PER_PAGE)
        );
      }
      
      const snapshot = await getDocs(q);
      
      const participantsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        status: doc.data().status || 'active'
      })) as LottoParticipation[];

      if (loadMore) {
        setParticipants(prev => [...prev, ...participantsData]);
      } else {
        setParticipants(participantsData);
      }
      
      // Mettre à jour le dernier document et vérifier s'il y a plus de données
      if (snapshot.docs.length > 0) {
        setLastDoc(snapshot.docs[snapshot.docs.length - 1]);
        setHasMore(snapshot.docs.length === ITEMS_PER_PAGE);
      } else {
        setHasMore(false);
      }
    } catch (err) {
      console.error('Error fetching participants:', err);
      setError('Erreur lors du chargement des participants');
    } finally {
      if (loadMore) {
        setLoadingMore(false);
      } else {
        setLoading(false);
      }
    }
  };

  const fetchTicketById = async (ticketId: string): Promise<LottoParticipation | null> => {
    try {
      setError(null);
      const ticketRef = doc(db, 'lotto_participations', ticketId);
      const ticketSnap = await getDoc(ticketRef);
      
      if (ticketSnap.exists()) {
        const ticketData = {
          id: ticketSnap.id,
          ...ticketSnap.data(),
          status: ticketSnap.data().status || 'active'
        } as LottoParticipation;
        
        setScannedTicket(ticketData);
        return ticketData;
      }
      
      return null;
    } catch (err) {
      console.error('Error fetching ticket by ID:', err);
      setError('Erreur lors de la récupération du ticket');
      return null;
    }
  };

  const loadMoreParticipants = () => {
    if (!loadingMore && hasMore) {
      fetchParticipants(true);
    }
  };

  useEffect(() => {
    fetchParticipants();
  }, []);

  const cancelParticipation = async (participationId: string, cancelledBy: string) => {
    if (!currentUser && !cancelledBy) {
      throw new Error('Utilisateur non connecté');
    }

    try {
      setError(null);
      await LottoService.cancelParticipation(participationId, cancelledBy || currentUser!.uid);
      // Ne pas recharger automatiquement la liste car on redirige vers une page de succès
      // await fetchParticipants();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erreur lors de l\'annulation du ticket';
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  return { 
    participants, 
    scannedTicket,
    setScannedTicket,
    fetchTicketById,
    loading, 
    error,
    hasMore,
    loadingMore,
    loadMoreParticipants,
    cancelParticipation,
    refreshParticipants: fetchParticipants
  };
}
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import CountdownTimer from '../components/CountdownTimer';

const ROWS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];

export default function SeatSelectionPage() {
  const { id: concertId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [concert, setConcert] = useState(null);
  const [seats, setSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const fetchSeatData = useCallback(async () => {
    try {
      const [concertRes, seatsRes] = await Promise.all([
        api.get(`/concerts/${concertId}`),
        api.get(`/seats/${concertId}`),
      ]);
      setConcert(concertRes.data);
      setSeats(seatsRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load seats');
    } finally {
      setLoading(false);
    }
  }, [concertId]);

  useEffect(() => {
    fetchSeatData();

    const socketUrl = import.meta.env.VITE_API_URL || window.location.origin;
    const socket = io(socketUrl);
    socket.emit('joinConcert', concertId);

    socket.on('seatsUpdated', (payload) => {
      if (payload.concertId === concertId) {
        fetchSeatData();
      }
    });

    return () => {
      socket.emit('leaveConcert', concertId);
      socket.disconnect();
    };
  }, [concertId, fetchSeatData]);

  // Seats currently held by the logged-in user
  const myHeldSeats = useMemo(() => {
    if (!user) return [];
    const currentUserId = String(user._id || user.id || '');
    return seats.filter(
      (s) =>
        s.status === 'HELD' &&
        String(s.heldBy?._id || s.heldBy || '') === currentUserId &&
        s.holdExpiresAt &&
        new Date(s.holdExpiresAt) > new Date()
    );
  }, [seats, user]);

  const holdExpiresAt = myHeldSeats.length > 0 ? myHeldSeats[0].holdExpiresAt : null;

  const toggleSeat = (seat) => {
    setError('');
    setSuccessMsg('');
    if (seat.status !== 'AVAILABLE') return;

    setSelectedSeats((prev) =>
      prev.includes(seat.seatNumber)
        ? prev.filter((s) => s !== seat.seatNumber)
        : [...prev, seat.seatNumber]
    );
  };

  const handleHoldSeats = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (selectedSeats.length === 0) return;

    setActionLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      const { data } = await api.post('/seats/hold', {
        concertId,
        seatNumbers: selectedSeats,
      });
      if (Array.isArray(data.seats)) {
        const heldMap = new Map(data.seats.map((s) => [s.seatNumber, s]));
        setSeats((prev) => prev.map((s) => heldMap.get(s.seatNumber) || s));
      }
      setSelectedSeats([]);
      setSuccessMsg('Seats held for 5 minutes! Proceed to confirm and pay.');
    } catch (err) {
      setError(err.response?.data?.message || 'Could not hold selected seats');
      await fetchSeatData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleReleaseHold = async () => {
    if (myHeldSeats.length === 0) return;
    setActionLoading(true);
    setError('');
    setSuccessMsg('');
    try {
      await api.post('/seats/release', {
        concertId,
        seatNumbers: myHeldSeats.map((s) => s.seatNumber),
      });
      setSuccessMsg('Held seats released back to available.');
      await fetchSeatData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to release seats');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateBooking = async (goToPayment = false) => {
    if (myHeldSeats.length === 0) return;
    setActionLoading(true);
    setError('');
    try {
      const { data } = await api.post('/bookings/create', {
        concertId,
        seatNumbers: myHeldSeats.map((s) => s.seatNumber),
      });
      navigate(goToPayment ? `/payment/${data._id}` : `/booking/${data._id}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create booking');
      await fetchSeatData();
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="loading">Loading seat map...</div>;

  const totalPrice = concert ? selectedSeats.length * concert.ticketPrice : 0;
  const heldTotalPrice = concert ? myHeldSeats.length * concert.ticketPrice : 0;

  return (
    <div>
      <div className="page-header">
        <h1>{concert?.title} - Select Seats</h1>
        <p>
          {concert?.venue} • ₹{concert?.ticketPrice} per ticket
        </p>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {successMsg && <div className="alert alert-success">{successMsg}</div>}

      <div className="seat-layout-wrapper">
        <div className="card">
          <div className="legend">
            <div className="legend-item">
              <span className="legend-box seat-available"></span> Available
            </div>
            <div className="legend-item">
              <span className="legend-box seat-held"></span> Temporarily Held
            </div>
            <div className="legend-item">
              <span className="legend-box seat-sold"></span> Sold
            </div>
            <div className="legend-item">
              <span className="legend-box seat-selected"></span> Selected by You
            </div>
          </div>

          <div className="stage-banner">STAGE THIS WAY</div>

          <div className="seat-grid">
            {ROWS.map((row) => (
              <div key={row} className="seat-row">
                <span className="row-label">{row}</span>
                {seats
                  .filter((s) => s.seatNumber.startsWith(row))
                  .map((seat) => {
                    const isSelected = selectedSeats.includes(seat.seatNumber);
                    const isMineHeld =
                      seat.status === 'HELD' && user && seat.heldBy === user._id;

                    let seatClass = 'seat-available';
                    if (seat.status === 'SOLD') seatClass = 'seat-sold';
                    else if (seat.status === 'HELD') seatClass = 'seat-held';
                    else if (isSelected) seatClass = 'seat-selected';

                    return (
                      <button
                        key={seat._id}
                        type="button"
                        onClick={() => toggleSeat(seat)}
                        disabled={seat.status !== 'AVAILABLE'}
                        title={
                          isMineHeld
                            ? `${seat.seatNumber} (Held by you)`
                            : `${seat.seatNumber} (${seat.status})`
                        }
                        className={`seat-btn ${seatClass}`}
                      >
                        {seat.seatNumber}
                      </button>
                    );
                  })}
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2 style={{ marginBottom: 14 }}>Booking Summary</h2>

          {myHeldSeats.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <CountdownTimer
                expiresAt={holdExpiresAt}
                onExpire={() => {
                  setSuccessMsg('');
                  setError('Your 5-minute seat hold expired.');
                  fetchSeatData();
                }}
              />
              <div className="summary-row">
                <span>Your Held Seats</span>
                <strong>{myHeldSeats.map((s) => s.seatNumber).join(', ')}</strong>
              </div>
              <div className="summary-row">
                <span>Total Amount</span>
                <strong>₹{heldTotalPrice}</strong>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 14 }}>
                <button
                  onClick={() => handleCreateBooking(true)}
                  disabled={actionLoading}
                  className="btn btn-success"
                >
                  {actionLoading ? 'Processing...' : 'Direct Pay Now'}
                </button>
                <button
                  onClick={() => handleCreateBooking(false)}
                  disabled={actionLoading}
                  className="btn btn-primary"
                >
                  View Booking Confirmation
                </button>
                <button
                  onClick={handleReleaseHold}
                  disabled={actionLoading}
                  className="btn btn-outline"
                >
                  Release Held Seats
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="summary-row">
              <span>Selected Seats</span>
              <strong>{selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}</strong>
            </div>
            <div className="summary-row">
              <span>Ticket Price</span>
              <span>₹{concert?.ticketPrice || 0}</span>
            </div>
            <div className="summary-row" style={{ borderBottom: 'none', fontSize: '1.1rem' }}>
              <strong>Total</strong>
              <strong style={{ color: 'var(--primary)' }}>₹{totalPrice}</strong>
            </div>

            <button
              onClick={handleHoldSeats}
              disabled={selectedSeats.length === 0 || actionLoading}
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 14 }}
            >
              {actionLoading ? 'Holding Seats...' : 'Hold Seats (5 Min)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

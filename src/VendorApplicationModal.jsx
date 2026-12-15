import React, { useState } from 'react';
import { X, Store, Phone, MapPin, FileText, CheckCircle, AlertCircle, Loader2, ArrowRight, MessageCircle } from 'lucide-react';
import { supabase, MALIAN_CITIES } from './supabase';
import { useAuth } from './auth';
import { useToast } from './ToastContext';

export default function VendorApplicationModal({ user, onClose, onApplied }) {
  const { profile, setRole, updateProfile, refreshProfile, locale } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const isFr = locale === 'fr';

  const [form, setForm] = useState({
    business_name: '',
    phone: profile?.phone || user?.user_metadata?.phone || '',
    whatsapp: profile?.phone || user?.user_metadata?.phone || '',
    city: 'Bamako',
    address: '',
    description_fr: ''
  });
  const [status, setStatus] = useState({ type: '', text: '' });
  const [busy, setBusy] = useState(false);

  const update = (e) => {
    setForm((v) => ({ ...v, [e.target.name]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!user) return;

    if (!form.business_name.trim() || !form.phone.trim() || !form.whatsapp.trim()) {
      setStatus({
        type: 'error',
        text: isFr
          ? 'Veuillez remplir le nom de l’entreprise, le téléphone et le numéro WhatsApp.'
          : 'Please enter business name, phone and WhatsApp number.'
      });
      return;
    }

    setBusy(true);
    setStatus({ type: '', text: '' });

    try {
      const cleanWa = form.whatsapp.replace(/\D/g, '');
      const waNumber = cleanWa.startsWith('223') ? cleanWa : `223${cleanWa}`;
      const slug = form.business_name.toLowerCase().replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');

      if (supabase) {
        // Step 1: Ensure public.profiles row exists for user.id before vendor query/insert
        const { data: profileCheck, error: profileCheckErr } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (profileCheckErr) {
          console.error('Supabase Query Error (VendorApplication profile check):', profileCheckErr);
        }

        if (!profileCheck) {
          const defaultName = user.user_metadata?.full_name || form.business_name.trim() || 'Utilisateur';
          const { error: insertProfileErr } = await supabase
            .from('profiles')
            .insert([{
              id: user.id,
              full_name: defaultName,
              phone: form.phone.trim() || user.user_metadata?.phone || '',
              role: 'buyer'
            }]);

          if (insertProfileErr) {
            console.error('Supabase Query Error (VendorApplication insert fallback profile):', insertProfileErr);
            throw insertProfileErr;
          }
        }

        // Step 2: Now that public.profiles exists, check if vendor already exists for this owner
        const { data: existingVendor, error: checkError } = await supabase
          .from('vendors')
          .select('id')
          .eq('owner_id', user.id)
          .maybeSingle();

        if (checkError) {
          console.error('Supabase Query Error (VendorApplication check existing):', checkError);
          throw checkError;
        }

        const resolvedAddress = form.address.trim()
          ? `${form.city} · ${form.address.trim()}`
          : `${form.city}, Mali`;

        if (existingVendor?.id) {
          const updatePayload = {
            store_name: form.business_name.trim(),
            business_name: form.business_name.trim(),
            phone: form.phone.trim(),
            whatsapp: waNumber,
            city: form.city,
            address: resolvedAddress,
            description_fr: form.description_fr.trim() || null,
            approval_status: 'pending'
          };
          let { error: vendorUpdateError } = await supabase
            .from('vendors')
            .update(updatePayload)
            .eq('id', existingVendor.id);

          if (vendorUpdateError && /city/i.test(vendorUpdateError.message || '')) {
            const { city: _ignoreCity, ...fallbackPayload } = updatePayload;
            const retry = await supabase
              .from('vendors')
              .update(fallbackPayload)
              .eq('id', existingVendor.id);
            vendorUpdateError = retry.error;
          }

          if (vendorUpdateError) {
            console.error('Supabase Query Error (VendorApplication update):', vendorUpdateError);
            throw vendorUpdateError;
          }
        } else {
          // Pass user.id as owner_id to public.vendors only AFTER confirming public.profiles row exists
          const insertPayload = {
            owner_id: user.id,
            store_name: form.business_name.trim(),
            business_name: form.business_name.trim(),
            slug: `${slug}-${Date.now().toString().slice(-4)}`,
            phone: form.phone.trim(),
            whatsapp: waNumber,
            city: form.city,
            address: resolvedAddress,
            description_fr: form.description_fr.trim() || null,
            approval_status: 'pending'
          };
          let { error: vendorError } = await supabase.from('vendors').insert(insertPayload);

          if (vendorError && /city/i.test(vendorError.message || '')) {
            const { city: _ignoreCity, ...fallbackInsert } = insertPayload;
            const retry = await supabase.from('vendors').insert(fallbackInsert);
            vendorError = retry.error;
          }

          if (vendorError) {
            console.error('Supabase Query Error (VendorApplication insert):', vendorError);
            throw vendorError;
          }
        }

        // Step 3: Update public.profiles role to 'vendor'
        const { error: profileError } = await supabase
          .from('profiles')
          .update({
            role: 'vendor',
            phone: form.phone.trim() || form.whatsapp.trim()
          })
          .eq('id', user.id);

        if (profileError) {
          console.error('Supabase Query Error (VendorApplication profile update):', profileError);
          throw profileError;
        }
      }

      // 3. Immediately update client auth state role to 'vendor'
      if (setRole) {
        setRole('vendor');
      }
      if (updateProfile) {
        await updateProfile({ role: 'vendor', phone: form.phone.trim() });
      }
      if (refreshProfile) {
        await refreshProfile();
      }

      const successMessage = isFr
        ? 'Candidature vendeur envoyée avec succès !'
        : 'Vendor application submitted successfully!';

      showSuccessToast(successMessage);

      setStatus({
        type: 'success',
        text: isFr
          ? 'Candidature enregistrée ! Votre compte est configuré comme vendeur. Votre vitrine sera publiée dès validation administrative.'
          : 'Application recorded! Your profile is now set as a vendor. Your store will be publicly visible upon admin approval.'
      });

      if (onApplied) {
        onApplied();
      }

      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err) {
      console.error('Vendor application error:', err);
      const errMsg = isFr
        ? "Erreur lors de l'envoi de la candidature"
        : 'Error submitting vendor application';
      setStatus({
        type: 'error',
        text: err?.message ? `${errMsg} : ${err.message}` : errMsg
      });
      showErrorToast(errMsg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay auth-overlay" onClick={onClose}>
      <section className="auth-modal application-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>

        <p className="eyebrow">DRIPX+ · {isFr ? 'DEVENIR VENDEUR' : 'BECOME A VENDOR'}</p>
        <h2>{isFr ? 'Ouvrez votre atelier.' : 'Open your workshop.'}</h2>
        <p className="auth-intro">
          {isFr
            ? 'Remplissez les informations de votre entreprise pour rejoindre les créateurs masculins partout au Mali.'
            : 'Fill in your business details to join menswear artisans across Mali.'}
        </p>

        <form onSubmit={submit}>
          <label>
            <Store size={16} />
            <input
              name="business_name"
              value={form.business_name}
              onChange={update}
              placeholder={isFr ? 'Nom de l’entreprise / Atelier' : 'Business / Brand name'}
              required
            />
          </label>

          <label>
            <Phone size={16} />
            <input
              name="phone"
              value={form.phone}
              onChange={update}
              placeholder={isFr ? 'Numéro de téléphone' : 'Phone number'}
              required
            />
          </label>

          <label>
            <MessageCircle size={16} />
            <input
              name="whatsapp"
              value={form.whatsapp}
              onChange={update}
              placeholder={isFr ? 'Numéro WhatsApp (avec 223...)' : 'WhatsApp number'}
              required
            />
          </label>

          <label>
            <MapPin size={16} />
            <select name="city" value={form.city} onChange={update} required>
              {MALIAN_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>

          <label>
            <MapPin size={16} />
            <input
              name="address"
              value={form.address}
              onChange={update}
              placeholder={isFr ? 'Quartier ou atelier (ex: Badalabougou, Bamako)' : 'Workshop neighborhood / address'}
            />
          </label>

          <label className="textarea-label">
            <FileText size={16} />
            <textarea
              name="description_fr"
              value={form.description_fr}
              onChange={update}
              placeholder={isFr ? 'Spécialités, types d’habits, coupes…' : 'Specialties, cuts, craft details…'}
              rows={2}
            />
          </label>

          {status.text && (
            <div className={`auth-status-box ${status.type}`}>
              {status.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle size={15} />}
              <span>{status.text}</span>
            </div>
          )}

          <button className="primary full" type="submit" disabled={busy}>
            {busy ? (
              <>
                <Loader2 size={16} className="spin" />
                {isFr ? 'Enregistrement…' : 'Submitting…'}
              </>
            ) : (
              <>
                {isFr ? 'Envoyer ma candidature vendeur' : 'Submit Vendor Application'}
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
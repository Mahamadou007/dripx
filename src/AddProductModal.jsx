import React, { useState, useRef, useEffect } from 'react';
import { X, Upload, Image as ImageIcon, Loader2, AlertCircle, CheckCircle, Plus, Info } from 'lucide-react';
import { supabase, uploadProductImage, getCategories, getVendorByOwner, notifyProductSubscribers } from './supabase';
import { useAuth } from './auth';
import { useToast } from './ToastContext';

export default function AddProductModal({ vendorId, onClose, onProductCreated }) {
  const { user, profile, locale } = useAuth();
  const { success: showSuccessToast, error: showErrorToast } = useToast();
  const isFr = locale === 'fr';

  const fileInputRef = useRef(null);
  const [categories, setCategories] = useState([]);
  const [resolvedVendor, setResolvedVendor] = useState(null);
  const [loadingVendor, setLoadingVendor] = useState(true);

  const initialFormData = {
    title: '',
    title_fr: '',
    title_en: '',
    category_id: '',
    price_xof: '',
    description: '',
    description_fr: '',
    stock_status: 'in_stock',
    image_url: ''
  };

  const [formData, setFormData] = useState(initialFormData);
  const [selectedSizes, setSelectedSizes] = useState(['M', 'L', 'XL']);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const resetForm = () => {
    setFormData({
      title: '',
      title_fr: '',
      title_en: '',
      category_id: '',
      price_xof: '',
      description: '',
      description_fr: '',
      stock_status: 'in_stock',
      image_url: ''
    });
    setSelectedSizes(['M', 'L', 'XL']);
    setSelectedFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setError('');
    setSuccess('');
  };

  // 1. Dynamic Category Fetching and vendor resolution
  useEffect(() => {
    let isMounted = true;

    async function init() {
      // Fetch Categories dynamically from Supabase on load
      if (supabase) {
        const { data, error } = await supabase.from('categories').select('*').order('name');
        if (isMounted && !error && data) {
          setCategories(data);
        } else {
          const catRes = await getCategories();
          if (isMounted && catRes.data) setCategories(catRes.data);
        }
      } else {
        const catRes = await getCategories();
        if (isMounted && catRes.data) setCategories(catRes.data);
      }

      // Fetch corresponding vendors.id (SELECT id, approval_status FROM vendors WHERE owner_id = auth.uid())
      if (user?.id) {
        if (vendorId && vendorId !== 'v-01' && vendorId !== user.id) {
          // If a valid vendorId was explicitly passed from dashboard
          if (supabase) {
            const { data: vData } = await supabase
              .from('vendors')
              .select('*')
              .eq('id', vendorId)
              .maybeSingle();
            if (isMounted) setResolvedVendor(vData || { id: vendorId, approval_status: 'approved' });
          } else {
            if (isMounted) setResolvedVendor({ id: vendorId, approval_status: 'approved' });
          }
        } else {
          // Look up user's corresponding vendor record
          const { data: vData } = await getVendorByOwner(user.id);
          if (isMounted) {
            setResolvedVendor(vData);
          }
        }
      }
      if (isMounted) setLoadingVendor(false);
    }

    init();
    return () => {
      isMounted = false;
    };
  }, [user, vendorId]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const handleToggleSize = (s) => {
    setSelectedSizes((prev) => {
      const exists = (prev || []).includes(s);
      return exists ? prev.filter((x) => x !== s) : [...(prev || []), s];
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    const titleVal = (formData.title || formData.title_fr || '').trim();
    if (!titleVal || !formData.price_xof) {
      setError(isFr ? 'Titre et prix obligatoires.' : 'Title and price are required.');
      return;
    }

    setBusy(true);
    setError('');

    try {
      if (!user) {
        const msg = isFr ? "Erreur: Vous devez être connecté pour publier." : "Error: You must be logged in to publish.";
        setError(msg);
        showErrorToast(msg);
        return;
      }

      // 1. Vendor Record Lookup: Resolve exact vendors.id associated with the logged-in user
      let vendor = null;
      if (supabase) {
        const { data: vendorData, error: vendorErr } = await supabase
          .from('vendors')
          .select('id, approval_status, store_name, business_name')
          .eq('owner_id', user.id)
          .maybeSingle();

        if (vendorErr) {
          console.error("Vendor lookup error:", vendorErr);
        }
        vendor = vendorData;
      } else {
        vendor = resolvedVendor;
      }

      if (!vendor) {
        const msg = isFr ? "Erreur: Vous n'avez pas encore d'atelier enregistré." : "Error: You do not have a registered workshop yet.";
        setError(msg);
        showErrorToast(msg);
        return;
      }

      if (vendor.approval_status !== 'approved' && profile?.role !== 'admin') {
        const msg = isFr ? "Votre atelier est en attente d'approbation par l'administrateur." : "Your workshop is pending approval by the administrator.";
        setError(msg);
        showErrorToast(msg);
        return;
      }

      // 2. Upload image if selected from native device file picker
      let uploadedImageUrl = formData.image_url?.trim() || null;
      if (selectedFile) {
        setUploadingImage(true);
        const { url: uploadedUrl, error: uploadErr } = await uploadProductImage(selectedFile);
        setUploadingImage(false);

        if (uploadErr) {
          console.warn("Image upload warning:", uploadErr);
        }

        if (uploadedUrl) {
          uploadedImageUrl = uploadedUrl;
        }
      }

      // 3. Payload Construction
      const payload = {
        vendor_id: vendor.id,
        title: titleVal,
        category_id: formData.category_id ? formData.category_id : null,
        price_xof: Number(formData.price_xof),
        description: formData.description || formData.description_fr || '',
        stock_status: formData.stock_status || 'in_stock',
        sizes: selectedSizes || [],
        image_url: uploadedImageUrl || null,
        is_published: true
      };

      let createdProduct = {
        id: `p-${Date.now()}`,
        ...payload,
        title_fr: titleVal,
        title_en: formData.title_en?.trim() || titleVal,
        description_fr: payload.description,
        sizes: payload.sizes,
        vendor: {
          id: vendor.id,
          store_name: vendor.store_name || vendor.business_name || 'Atelier Kayes',
          business_name: vendor.business_name || vendor.store_name || 'Atelier Kayes',
          approval_status: vendor.approval_status
        }
      };

      // 4. Product Insertion: Insert into public.products
      if (supabase) {
        const { data, error: insertErr } = await supabase
          .from('products')
          .insert([payload])
          .select(`
            *,
            category:categories ( id, slug, name ),
            vendor:vendors ( id, store_name, business_name, phone, whatsapp, approval_status )
          `)
          .single();

        if (insertErr) {
          console.error("Product insert error:", insertErr);
          const alertMsg = (isFr ? "Erreur lors de la publication: " : "Error during publication: ") + (insertErr.message || insertErr);
          setError(alertMsg);
          showErrorToast(alertMsg);
          // UX Protection: Leave user's form inputs intact so they don't lose typed text
          return;
        }

        if (data) {
          createdProduct = { ...createdProduct, ...data };
        }
      }

      // 5. Immediate State Refetch & Subscriber notification
      notifyProductSubscribers(createdProduct, 'INSERT');

      const successToastMsg = isFr ? 'Article publié avec succès !' : 'Piece published successfully!';
      showSuccessToast(successToastMsg);

      if (onProductCreated) {
        onProductCreated(createdProduct);
      }

      // UX Protection: Reset form and close modal on success
      resetForm();
      onClose();
    } catch (err) {
      console.error('Submit product error:', err);
      const errMsg = err.message || (isFr ? 'Erreur lors de la publication' : 'Error publishing piece');
      setError(errMsg);
      showErrorToast(errMsg);
      // UX Protection: Leave user's form inputs intact on error
    } finally {
      setBusy(false);
      setUploadingImage(false);
    }
  };

  const isPendingVendor = resolvedVendor && resolvedVendor.approval_status !== 'approved';

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal-box add-product-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose} aria-label="Fermer">
          <X size={18} />
        </button>

        <p className="eyebrow">DRIPX+ · {isFr ? 'NOUVEL ARTICLE' : 'NEW PIECE'}</p>
        <h2>{isFr ? 'Publier un article' : 'Publish a Piece'}</h2>

        {isPendingVendor && (
          <div className="pending-alert-banner" style={{ marginBottom: '14px' }}>
            <Info size={16} />
            <div>
              <strong>{isFr ? 'Compte en attente de validation' : 'Account pending approval'}</strong>
              <p style={{ margin: 0, fontSize: '11px' }}>
                {isFr
                  ? 'Cet article sera enregistré et deviendra automatiquement visible sur le catalogue dès que votre atelier sera approuvé par l’administration.'
                  : 'This piece will be saved as unlisted and will automatically appear in the public catalog once your workshop is approved.'}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={submit}>
          {/* Native Device Image Upload Picker */}
          <div className="image-upload-section">
            <span className="upload-title">
              {isFr ? 'Photo de la pièce (depuis votre appareil)' : 'Product Photo (Device Upload)'}
            </span>

            <div
              className={`image-drop-area ${previewUrl ? 'has-preview' : ''}`}
              onClick={() => fileInputRef.current?.click()}
            >
              {previewUrl ? (
                <div className="preview-container">
                  <img src={previewUrl} alt="Aperçu" className="upload-preview-img" />
                  <div className="preview-overlay">
                    <Upload size={18} />
                    <span>{isFr ? 'Changer la photo' : 'Change photo'}</span>
                  </div>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <div className="upload-icon-circle">
                    <ImageIcon size={24} />
                  </div>
                  <strong>{isFr ? 'Prendre une photo ou importer un fichier' : 'Take a photo or upload from device'}</strong>
                  <span>{isFr ? 'JPG, PNG ou WebP acceptés' : 'JPG, PNG or WebP accepted'}</span>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            <div style={{ marginTop: '8px' }}>
              <input
                value={formData.image_url}
                onChange={(e) => {
                  setFormData({ ...formData, image_url: e.target.value });
                  if (e.target.value) setPreviewUrl(e.target.value);
                }}
                placeholder={isFr ? 'Ou collez une URL d’image externe (optionnel)' : 'Or paste an external image URL (optional)'}
                style={{ fontSize: '10px' }}
              />
            </div>
          </div>

          <div className="form-grid" style={{ marginTop: '14px' }}>
            <label>
              <span>{isFr ? 'Titre de la pièce' : 'Title'}</span>
              <input
                value={formData.title || formData.title_fr || ''}
                onChange={(e) => setFormData({ ...formData, title: e.target.value, title_fr: e.target.value })}
                placeholder="ex: Chemise col officier en lin"
                required
              />
            </label>

            <label>
              <span>{isFr ? 'Catégorie' : 'Category'}</span>
              <select
                value={formData.category_id || ''}
                onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                required
              >
                <option value="">{isFr ? 'Sélectionner une catégorie' : 'Select a category'}</option>
                {(categories || []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name || (isFr ? cat.name_fr : cat.name_en) || cat.slug}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{isFr ? 'Prix (XOF / F CFA)' : 'Price (XOF)'}</span>
              <input
                type="number"
                value={formData.price_xof}
                onChange={(e) => setFormData({ ...formData, price_xof: e.target.value })}
                placeholder="18500"
                min="0"
                required
              />
            </label>

            <label>
              <span>{isFr ? 'Disponibilité stock' : 'Stock Status'}</span>
              <select 
                value={formData.stock_status || 'in_stock'} 
                onChange={(e) => setFormData({ ...formData, stock_status: e.target.value })}
              >
                <option value="in_stock">{isFr ? 'En stock' : 'In stock'}</option>
                <option value="on_order">{isFr ? 'Sur commande' : 'Made to order'}</option>
                <option value="out_of_stock">{isFr ? 'Rupture de stock' : 'Out of stock'}</option>
              </select>
            </label>
          </div>

          <div style={{ marginTop: '12px' }}>
            <label>
              <span>{isFr ? 'Tailles disponibles' : 'Available Sizes'}</span>
              <div className="sizes-picker">
                {['S', 'M', 'L', 'XL', 'XXL', '3XL'].map((s) => (
                  <button
                    type="button"
                    key={s}
                    className={`size-chip ${(selectedSizes || []).includes(s) ? 'selected' : ''}`}
                    onClick={() => handleToggleSize(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </label>
          </div>

          <label style={{ marginTop: '12px', display: 'block' }}>
            <span>{isFr ? 'Description & Détails de coupe' : 'Description & Details'}</span>
            <textarea
              value={formData.description || formData.description_fr || ''}
              onChange={(e) => setFormData({ ...formData, description: e.target.value, description_fr: e.target.value })}
              placeholder={isFr ? 'Tissu, finitions, conseils d’entretien…' : 'Fabrics, cuts, care…'}
              rows={2}
            />
          </label>

          {error && (
            <div className="form-error">
              <AlertCircle size={14} /> {error}
            </div>
          )}

          {success && (
            <div className="auth-status-box success" style={{ marginTop: '10px' }}>
              <CheckCircle size={15} /> {success}
            </div>
          )}

          <button className="primary full" type="submit" disabled={busy || uploadingImage || loadingVendor}>
            {busy || uploadingImage ? (
              <>
                <Loader2 size={16} className="spin" />
                {uploadingImage
                  ? (isFr ? 'Téléchargement de la photo…' : 'Uploading image…')
                  : (isFr ? 'Publication en cours…' : 'Publishing…')}
              </>
            ) : (
              <>
                <Plus size={16} />
                {isFr ? 'Publier sur DripX+' : 'Publish to DripX+'}
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
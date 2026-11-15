// Add / edit a product. Cautious wording: nothing is labeled "safe" or
// "recommended" — the app only stores what the user reports.
import { useState } from 'react'
import { useStore } from '../../store.jsx'
import { useApp } from '../../appctx.js'
import { Btn, Field, Select, TextArea, TextInput, useUI } from '../ui.jsx'
import { act } from '../../lib/act-helper.js'
import { PRODUCT_CATEGORIES, PRODUCT_STATUS } from '../../lib/model.js'

export default function ProductForm({ product, defaultCategory }) {
  const store = useStore()
  const { closeModal } = useApp()
  const { toast, confirm } = useUI()
  const [f, setF] = useState(() => ({
    id: product?.id,
    name: product?.name || '',
    brand: product?.brand || '',
    category: product?.category || defaultCategory || 'shampoo',
    customCategory: product?.customCategory || '',
    ingredients: product?.ingredients || '',
    purpose: product?.purpose || '',
    directions: product?.directions || '',
    frequency: product?.frequency || '',
    addedDate: product?.addedDate || new Date().toISOString().slice(0, 10),
    purchaseDate: product?.purchaseDate || '',
    expiryDate: product?.expiryDate || '',
    status: product?.status || 'active',
    notes: product?.notes || '',
    reactions: product?.reactions || '',
  }))
  const set = (patch) => setF((prev) => ({ ...prev, ...patch }))

  const submit = (e) => {
    e.preventDefault()
    const name = f.name.trim()
    if (!name) {
      toast('Please give the product a name.', { tone: 'error' })
      return
    }
    if (product) {
      act(store, 'updateProduct', { ...f, name })
      toast('Product updated')
    } else {
      act(store, 'addProduct', { ...f, name })
      toast('Product added to your shelf')
    }
    closeModal()
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Delete “${product.name}”?`,
      body: 'It will also be unlinked from wash records and routine steps. Its usage history cannot be recovered.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    act(store, 'deleteProduct', product.id)
    toast('Product deleted')
    closeModal()
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="grid-2">
        <Field label="Product name">
          <TextInput data-autofocus value={f.name} onChange={(e) => set({ name: e.target.value })} required placeholder="e.g. Gentle daily shampoo" />
        </Field>
        <Field label="Brand (optional)">
          <TextInput value={f.brand} onChange={(e) => set({ brand: e.target.value })} />
        </Field>
      </div>

      <div className="grid-2">
        <Field label="Category">
          <Select value={f.category} onChange={(e) => set({ category: e.target.value })} options={PRODUCT_CATEGORIES} />
        </Field>
        {f.category === 'other' && (
          <Field label="Custom category">
            <TextInput value={f.customCategory} onChange={(e) => set({ customCategory: e.target.value })} placeholder="e.g. Scalp toner" />
          </Field>
        )}
        <Field label="Status">
          <Select value={f.status} onChange={(e) => set({ status: e.target.value })} options={PRODUCT_STATUS} />
        </Field>
      </div>

      <Field label="Ingredients (if known)">
        <TextArea value={f.ingredients} onChange={(e) => set({ ingredients: e.target.value })} placeholder="Copy from the label if you have it. Ingredient lists are often incomplete — the app stores them, it does not evaluate them." />
      </Field>

      <div className="grid-2">
        <Field label="Purpose">
          <TextInput value={f.purpose} onChange={(e) => set({ purpose: e.target.value })} placeholder="e.g. gentle cleansing" />
        </Field>
        <Field label="Usage frequency">
          <TextInput value={f.frequency} onChange={(e) => set({ frequency: e.target.value })} placeholder="e.g. every wash day" />
        </Field>
      </div>

      <Field label="Directions">
        <TextArea rows={2} value={f.directions} onChange={(e) => set({ directions: e.target.value })} placeholder="How you use it" />
      </Field>

      <div className="grid-3">
        <Field label="Added">
          <TextInput type="date" value={f.addedDate} onChange={(e) => set({ addedDate: e.target.value })} />
        </Field>
        <Field label="Purchased (optional)">
          <TextInput type="date" value={f.purchaseDate} onChange={(e) => set({ purchaseDate: e.target.value })} />
        </Field>
        <Field label="Expiry (optional)">
          <TextInput type="date" value={f.expiryDate} onChange={(e) => set({ expiryDate: e.target.value })} />
        </Field>
      </div>

      <Field label="Observed reactions (optional)">
        <TextArea rows={2} value={f.reactions} onChange={(e) => set({ reactions: e.target.value })} placeholder="e.g. slight stinging on day 2 — paused since" />
      </Field>

      <Field label="Personal notes (optional)">
        <TextArea rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>

      <p className="fineprint">
        Adding a product here only records it — it does not mean the product is suitable for your scalp or skin. Ingredient information may be
        incomplete, and this app does not evaluate safety or effectiveness.
      </p>

      <div className="form-actions">
        {product && (
          <Btn variant="ghost-danger" onClick={remove}>
            Delete
          </Btn>
        )}
        <span className="spacer" />
        <Btn variant="ghost" onClick={closeModal}>
          Cancel
        </Btn>
        <Btn variant="primary" type="submit">
          {product ? 'Save' : 'Add product'}
        </Btn>
      </div>
    </form>
  )
}

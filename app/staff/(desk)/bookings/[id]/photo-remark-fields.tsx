export function PhotoRemarkFields({ items }: { items: { sku: string; name: string }[] }) {
  return <>
    {items.length > 0 && <label className="field">Item (optional)
      <select name="photoRemarkSku">
        <option value="">General remark</option>
        {items.map(({ sku, name }) => <option key={sku} value={sku}>{name}</option>)}
      </select>
    </label>}
    <label className="field">Photo remarks (optional)
      <textarea name="photoRemark" rows={2} maxLength={1500} placeholder="Describe any damage or note the item's condition" />
    </label>
  </>;
}

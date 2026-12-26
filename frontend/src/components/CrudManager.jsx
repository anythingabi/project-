import { useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { useQuery } from '../lib/hooks.js';
import { Empty, Loading, Notice, PageHeader } from './ui.jsx';

function emptyValue(field) {
  if (field.type === 'checkbox') return field.default ?? false;
  if (field.default !== undefined) return field.default;
  return '';
}

function buildEmpty(fields, defaults) {
  const result = {};
  for (const field of fields) {
    result[field.name] = defaults && defaults[field.name] !== undefined ? defaults[field.name] : emptyValue(field);
  }
  return result;
}

function rowToForm(row, fields, defaults) {
  const result = {};
  for (const field of fields) {
    const value = row[field.name];
    if (field.type === 'checkbox') result[field.name] = Boolean(value);
    else result[field.name] = value === null || value === undefined ? '' : String(value);
  }
  return { ...buildEmpty(fields, defaults), ...result };
}

function formToPayload(form, fields) {
  const payload = {};
  for (const field of fields) {
    let value = form[field.name];
    if (field.type === 'checkbox') {
      payload[field.name] = Boolean(value);
    } else if (field.type === 'number') {
      payload[field.name] = value === '' || value === null ? null : Number(value);
    } else if (typeof value === 'string') {
      value = value.trim();
      payload[field.name] = value === '' ? (field.nullable ? null : '') : value;
    } else {
      payload[field.name] = value;
    }
  }
  return payload;
}

/* Generic admin table + form used by the catalog pages. */
export default function CrudManager({
  title,
  eyebrow,
  description,
  table,
  select = '*',
  order = 'created_at',
  ascending = false,
  columns,
  fields,
  defaults = {},
  rowActions = [],
  searchKeys = [],
  emptyText = 'Nothing here yet.',
  singular = 'record',
}) {
  const [form, setForm] = useState(() => buildEmpty(fields, defaults));
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState('');

  const { data: rows, loading, error: loadError, reload } = useQuery(async () => {
    const { data, error: queryError } = await supabase
      .from(table)
      .select(select)
      .order(order, { ascending });
    if (queryError) throw queryError;
    return data || [];
  }, [table, select, order, ascending]);

  const resetForm = () => {
    setForm(buildEmpty(fields, defaults));
    setEditing(null);
  };

  const onChange = (event) => {
    const { name, type, value, checked } = event.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    for (const field of fields) {
      if (field.required) {
        const value = form[field.name];
        const missing = field.type === 'checkbox' ? value !== true : value === '' || value === null || value === undefined;
        if (missing) {
          setError(`${field.label} is required.`);
          return;
        }
      }
    }

    const payload = formToPayload(form, fields);
    setBusy(true);
    try {
      if (editing) {
        const { error: updateError } = await supabase.from(table).update(payload).eq('id', editing.id);
        if (updateError) throw updateError;
        setNotice(`${singular.charAt(0).toUpperCase() + singular.slice(1)} updated.`);
      } else {
        const { error: insertError } = await supabase.from(table).insert({ ...defaults, ...payload });
        if (insertError) throw insertError;
        setNotice(`${singular.charAt(0).toUpperCase() + singular.slice(1)} added.`);
      }
      resetForm();
      reload();
    } catch (err) {
      if (err.code === '23505') setError('A record with that unique value already exists.');
      else if (err.code === '42501') setError('You do not have permission for this action.');
      else setError(err.message || 'Could not save. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const onEdit = (row) => {
    setEditing(row);
    setForm(rowToForm(row, fields, defaults));
    setError(null);
    setNotice(null);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onDelete = async (row) => {
    const label = row.name || row.title || row.code || row[columns[0]?.key] || 'this record';
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    setError(null);
    setNotice(null);
    const { error: deleteError } = await supabase.from(table).delete().eq('id', row.id);
    if (deleteError) {
      setError(deleteError.message || 'Could not delete. It may be in use by other records.');
      return;
    }
    setNotice(`${singular.charAt(0).toUpperCase() + singular.slice(1)} deleted.`);
    if (editing && editing.id === row.id) resetForm();
    reload();
  };

  const visibleRows = (rows || []).filter((row) => {
    if (!search.trim() || !searchKeys.length) return true;
    const needle = search.trim().toLowerCase();
    return searchKeys.some((key) => String(row[key] ?? '').toLowerCase().includes(needle));
  });

  return (
    <div>
      <PageHeader eyebrow={eyebrow} title={title} text={description} />

      <section className="card">
        <div className="card__head">
          <h2>{editing ? `Edit ${singular}` : `Add ${singular}`}</h2>
          {editing ? (
            <button type="button" className="text-link" onClick={resetForm}>
              Cancel edit
            </button>
          ) : null}
        </div>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {notice ? <Notice tone="success">{notice}</Notice> : null}
        <form className="form" onSubmit={onSubmit} noValidate>
          <div className="form-grid form-grid--3">
            {fields.map((field) => (
              <label
                key={field.name}
                className={`field${field.type === 'checkbox' ? ' field--check' : ''}${field.wide ? ' field--wide' : ''}`}
                htmlFor={`crud-${table}-${field.name}`}
              >
                <span className="field__label">
                  {field.label}
                  {field.required ? ' *' : ''}
                </span>
                {field.type === 'select' ? (
                  <select
                    id={`crud-${table}-${field.name}`}
                    className="input"
                    name={field.name}
                    value={form[field.name] ?? ''}
                    onChange={onChange}
                  >
                    {field.nullable ? <option value="">{field.placeholder || '— Any —'}</option> : null}
                    {!field.nullable && !field.options?.some((opt) => String(opt.value) === String(form[field.name])) ? (
                      <option value="">{field.placeholder || 'Select'}</option>
                    ) : null}
                    {(field.options || []).map((option) => (
                      <option key={String(option.value)} value={String(option.value)}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    id={`crud-${table}-${field.name}`}
                    className="input input--area"
                    name={field.name}
                    rows={field.rows || 3}
                    placeholder={field.placeholder}
                    value={form[field.name] ?? ''}
                    onChange={onChange}
                  />
                ) : field.type === 'checkbox' ? (
                  <span className="check-row">
                    <input
                      id={`crud-${table}-${field.name}`}
                      type="checkbox"
                      name={field.name}
                      checked={Boolean(form[field.name])}
                      onChange={onChange}
                    />
                    <span>{field.checkboxLabel || 'Enabled'}</span>
                  </span>
                ) : (
                  <input
                    id={`crud-${table}-${field.name}`}
                    className="input"
                    type={field.type || 'text'}
                    name={field.name}
                    placeholder={field.placeholder}
                    value={form[field.name] ?? ''}
                    onChange={onChange}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    required={field.required}
                  />
                )}
                {field.hint ? <span className="field__hint">{field.hint}</span> : null}
              </label>
            ))}
          </div>
          <div className="form-actions">
            <button className="btn btn--gold" type="submit" disabled={busy}>
              {busy ? 'Saving…' : editing ? 'Save Changes' : `Add ${singular}`}
            </button>
          </div>
        </form>
      </section>

      <section className="card">
        <div className="card__head">
          <h2>{title}</h2>
          {searchKeys.length ? (
            <input
              className="input input--search"
              type="search"
              placeholder="Search…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label={`Search ${title}`}
            />
          ) : null}
        </div>
        {loadError ? <Notice tone="error">{loadError.message}</Notice> : null}
        {loading ? (
          <Loading />
        ) : visibleRows.length === 0 ? (
          <Empty>{emptyText}</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.key}>{column.label}</th>
                  ))}
                  <th className="table__actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.id}>
                    {columns.map((column) => (
                      <td key={column.key} data-label={column.label}>
                        {column.render ? column.render(row) : String(row[column.key] ?? '—')}
                      </td>
                    ))}
                    <td className="table__actions">
                      <div className="row-actions">
                        {rowActions
                          .filter((action) => (action.hidden ? !action.hidden(row) : true))
                          .map((action) => (
                            <button
                              key={action.label}
                              type="button"
                              className="btn btn--ghost btn--xs"
                              onClick={() => action.onClick(row)}
                            >
                              {action.label}
                            </button>
                          ))}
                        <button type="button" className="btn btn--ghost btn--xs" onClick={() => onEdit(row)}>
                          Edit
                        </button>
                        <button type="button" className="btn btn--danger btn--xs" onClick={() => onDelete(row)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

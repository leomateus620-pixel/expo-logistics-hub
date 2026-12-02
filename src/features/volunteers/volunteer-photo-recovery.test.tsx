import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi, it, expect } from 'vitest';
import { VolunteerForm } from './VolunteerForm';
import type { VolunteerPhoto } from './types';

const fixture = vi.hoisted(() => ({ photo: undefined as VolunteerPhoto | undefined }));
vi.mock('./VolunteerPhotoPicker', () => ({
  VolunteerPhotoPicker: ({ onChange }: { onChange: (photo: VolunteerPhoto) => void }) =>
    <button type="button" onClick={() => onChange(fixture.photo!)}>Aplicar recorte</button>,
}));

function start() {
  fixture.photo = { file: new File(['synthetic'], 'qa.png', { type: 'image/png' }), crop: { x: 3, y: 5, size: 40 }, preview: 'blob:preview-qa' };
  const props = {
    unitName: 'Comissão de teste', onClose: vi.fn(), onSaved: vi.fn(), requestAccess: vi.fn(),
    save: vi.fn().mockResolvedValue({ person_id: 'person-a', membership_id: 'membership-a', version: 7 }),
    savePhoto: vi.fn(),
  };
  const page = render(<VolunteerForm {...props} />);
  fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: 'Validação interna' } });
  fireEvent.change(screen.getByLabelText(/^E-mail/), { target: { value: 'qa@example.invalid' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar recorte' }));
  return { ...props, ...page };
}

it('keeps one person, saved version, request ID and crop after a failed upload', async () => {
  const form = start();
  form.savePhoto.mockRejectedValueOnce(new Error('Falha no upload')).mockResolvedValueOnce({ version: 8 });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar', exact: true }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Falha no upload');
  expect(screen.getByText('Cadastro salvo nesta equipe')).toBeVisible();
  expect(screen.getByText('Foto com atualização pendente')).toBeVisible();
  expect(screen.getByLabelText(/Nome completo/)).toBeDisabled();
  expect(form.onSaved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Tentar salvar foto novamente' }));
  await waitFor(() => expect(form.onSaved).toHaveBeenCalledWith('person-a', 'saved'));
  expect(form.save).toHaveBeenCalledOnce();
  expect(form.savePhoto).toHaveBeenCalledTimes(2);
  expect(form.savePhoto.mock.calls[0]).toEqual(form.savePhoto.mock.calls[1]);
  expect(form.savePhoto.mock.calls[0].slice(0, 3)).toEqual(['person-a', 7, fixture.photo]);
  expect(form.requestAccess).not.toHaveBeenCalled();
});

it('stops staged work after the scoped form has been unmounted', async () => {
  const form = start();
  let finish!: (row: unknown) => void;
  form.save.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Salvar', exact: true }));
  form.unmount();
  await act(async () => { finish({ person_id: 'person-a', membership_id: 'membership-a', version: 1 }); });
  expect(form.savePhoto).not.toHaveBeenCalled();
  expect(form.requestAccess).not.toHaveBeenCalled();
});

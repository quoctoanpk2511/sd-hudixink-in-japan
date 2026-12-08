import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import { createBatchAction } from "../actions";
import { ActionForm } from "./action-form";

export function CreateBatchForm({ carriers }: { carriers: { id: string; name: string }[] }) {
  return (
    <ActionForm action={createBatchAction}>
      <Field label="Tên đợt" required hint="Ví dụ: Đợt tháng 12">
        <Input name="name" maxLength={200} autoComplete="off" />
      </Field>
      <Field label="Đơn vị vận chuyển" hint="Cách tính cân và đơn giá cước được sao từ đơn vị này, sửa riêng cho đợt được.">
        <Select name="carrierId" defaultValue="">
          <option value="">Chưa chọn</option>
          {carriers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Ghi chú">
        <Textarea name="note" rows={2} />
      </Field>
      <SubmitButton pendingLabel="Đang tạo…" className="w-full sm:w-auto">
        Tạo đợt
      </SubmitButton>
    </ActionForm>
  );
}

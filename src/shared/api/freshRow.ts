import { ResponseModel } from "@variamosple/variamos-components";

/** Said when the item left the page between the read of the list and now. */
export const ROW_CHANGED_MESSAGE =
  "This item changed since the list was read. The list is shown again: check it and try once more.";

/**
 * Changes one field of a list item from the item as the service holds it
 * now, not as the list read it minutes ago (FEB-07, part of the screen).
 * The services only take whole rows: sending the old row would bring back
 * a name changed in the meantime. The page of the list is read again just
 * before the change, and the change applied to the row found there. A row
 * no longer on that page is not changed: the list is read again instead.
 */
export const changeFreshRow = async <
  Row extends { id?: string | number },
  Answer,
>(
  readPage: () => Promise<ResponseModel<Row[]>>,
  id: Row["id"],
  change: (row: Row) => Promise<ResponseModel<Answer>>,
  onRowGone: () => void,
): Promise<ResponseModel<Answer>> => {
  const page = await readPage();
  if (page.errorCode) {
    return new ResponseModel<Answer>(page.transactionId).withError(
      Number(page.errorCode) || 500,
      page.message ?? "",
    );
  }
  const row = page.data?.find((item) => item.id === id);
  if (!row) {
    onRowGone();
    return new ResponseModel<Answer>("changeFreshRow").withError(
      409,
      ROW_CHANGED_MESSAGE,
    );
  }
  return change(row);
};

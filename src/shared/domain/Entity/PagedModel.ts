// The page asked of a paginated list. Same shape as the PagedModel of
// @variamosple/variamos-components, which its usePaginatedQuery hook expects,
// so that the domain does not depend on the component library.

/** The most items a page may ask: the admin service refuses more (EV-147). */
export const MAX_PAGE_SIZE = 100;

const DEFAULT_PAGE_SIZE = 20;

export class PagedModel {
  public pageSize: number;

  constructor(
    public pageNumber = 1,
    pageSize = DEFAULT_PAGE_SIZE,
  ) {
    // A size the services would refuse is brought within their bounds
    this.pageSize = Number.isInteger(pageSize)
      ? Math.min(Math.max(pageSize, 1), MAX_PAGE_SIZE)
      : DEFAULT_PAGE_SIZE;
  }
}

import { Paginator } from "@variamosple/variamos-components";
import type { FC } from "react";
import { Table } from "react-bootstrap";
import { TableStateRow } from "@/shared/components/TableStateRow";
import type { PaginationControlsProps } from "@/shared/hoc/WithPagination";
import type { ListState } from "@/shared/hooks/usePagedList";
import { type FollowUp, serviceKeyOf } from "../../domain/actionFollowUp";
import type { MicroService } from "../../domain/Entity/MicroService";
import { MicroServiceRowComponent } from "./MicroserviceRow";

export interface MicroServiceListParameters extends PaginationControlsProps {
  items: MicroService[];
  state?: ListState;
  onMicroServiceStart?: (microservice: MicroService) => void;
  onMicroServiceRestart?: (microservice: MicroService) => void;
  onMicroServiceStop?: (microservice: MicroService) => void;
  onMicroServiceConfigure?: (microservice: MicroService) => void;
  onMicroServiceAnnounce?: (microservice: MicroService) => void;
  // Actions under way, by service key
  followUps?: Record<string, FollowUp>;
}

export const MicroServiceList: FC<MicroServiceListParameters> = ({
  items,
  state,
  currentPage,
  totalPages,
  onPageChange,
  onMicroServiceStart,
  onMicroServiceRestart,
  onMicroServiceStop,
  onMicroServiceConfigure,
  onMicroServiceAnnounce,
  followUps,
}) => {
  return (
    <>
      <Paginator
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />

      <Table
        aria-busy={state?.isLoading}
        striped
        bordered
        hover
        responsive
        className="w-100 align-middle my-2"
      >
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Latency</th>
            <th>CPU</th>
            <th>Memory</th>
            <th>Uptime (30d)</th>
            <th>Port</th>
            <th>Containers</th>
            <th className="text-center">Actions</th>
          </tr>
        </thead>

        <tbody>
          {items?.map((microService) => (
            <MicroServiceRowComponent
              key={
                microService.id ||
                microService.serviceName ||
                microService.displayName
              }
              microService={microService}
              onMicroServiceStart={onMicroServiceStart}
              onMicroServiceRestart={onMicroServiceRestart}
              onMicroServiceStop={onMicroServiceStop}
              onMicroServiceConfigure={onMicroServiceConfigure}
              onMicroServiceAnnounce={onMicroServiceAnnounce}
              followUp={followUps?.[serviceKeyOf(microService)]}
            />
          ))}
          {state ? (
            <TableStateRow
              state={state}
              isEmpty={!items?.length}
              colSpan={9}
              items="microservices"
            />
          ) : null}
        </tbody>
      </Table>

      <Paginator
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={onPageChange}
      />
    </>
  );
};

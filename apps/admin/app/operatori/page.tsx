'use client';
// A-05 Operatori (09). T-10.
import { t } from '@ephorax/shared';
import { useState } from 'react';
import { PageHead } from '../../src/Shell';
import { OperatorsTable } from '../../src/operatori/List';
import { NewOperator } from '../../src/operatori/NewOperator';
import { useOperators } from '../../src/operatori/useOperators';
import { LoadError } from '../../src/ui/LoadError';

export default function Page() {
  const { ops, dogs, types, error, reload, today } = useOperators();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHead
        title={t('admin.nav.operatori')}
        actions={
          <button className="btn btn-primary" type="button" onClick={() => setCreating(true)}>
            {t('admin.operatori.new')}
          </button>
        }
      />
      {error ? <LoadError onRetry={() => void reload()} /> : null}
      {ops ? <OperatorsTable ops={ops} dogs={dogs} types={types} today={today} /> : null}
      {creating ? (
        <NewOperator
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void reload();
          }}
        />
      ) : null}
    </>
  );
}

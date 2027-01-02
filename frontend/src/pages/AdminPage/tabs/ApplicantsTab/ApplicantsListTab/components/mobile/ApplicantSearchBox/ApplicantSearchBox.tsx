import SearchField from '@/components/common/SearchField/SearchField';

interface ApplicantSearchBoxProps {
  value: string;
  onChange: (value: string) => void;
}

const ApplicantSearchBox = ({ value, onChange }: ApplicantSearchBoxProps) => {
  return (
    <SearchField
      appearance='card'
      iconMode='decorative'
      value={value}
      onChange={onChange}
      onClear={() => onChange('')}
      placeholder='지원자 이름을 검색해주세요'
      ariaLabel='지원자 검색창'
    />
  );
};

export default ApplicantSearchBox;

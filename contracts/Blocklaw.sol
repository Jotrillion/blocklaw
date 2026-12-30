// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Permissioned integrity log for case milestones. Store hashes, never case documents or personal data.
/// @dev This contract does not adjudicate cases, verify the truth of evidence, or provide legal advice.
contract Blocklaw {
    enum Role {
        None,
        Clerk,
        Counsel,
        Verifier,
        Judge
    }

    enum CaseStatus {
        Open,
        UnderReview,
        Hearing,
        Closed
    }

    struct CaseRecord {
        bytes32 matterIdHash;
        bytes32 metadataHash;
        bytes32 decisionHash;
        uint64 createdAt;
        CaseStatus status;
        address createdBy;
    }

    struct EvidenceRecord {
        bytes32 contentHash;
        address submittedBy;
        address verifiedBy;
        uint64 submittedAt;
        uint64 verifiedAt;
    }

    struct ArgumentRecord {
        bytes32 contentHash;
        address submittedBy;
        uint64 submittedAt;
    }

    address public immutable administrator;
    uint256 public caseCount;
    mapping(address => Role) public roles;
    mapping(uint256 => CaseRecord) private caseRecords;
    mapping(uint256 => EvidenceRecord[]) private evidenceRecords;
    mapping(uint256 => ArgumentRecord[]) private argumentRecords;
    mapping(uint256 => mapping(bytes32 => bool)) private evidenceHashExists;

    error Unauthorized();
    error InvalidInput();
    error CaseNotFound();
    error InvalidStatus();
    error DuplicateEvidence();

    event RoleUpdated(address indexed account, Role role);
    event CaseCreated(uint256 indexed caseId, bytes32 indexed matterIdHash, address createdBy);
    event CaseMetadataAnchored(uint256 indexed caseId, bytes32 metadataHash, address indexed updatedBy);
    event EvidenceSubmitted(uint256 indexed caseId, uint256 indexed evidenceIndex, bytes32 contentHash, address submittedBy);
    event EvidenceVerified(uint256 indexed caseId, uint256 indexed evidenceIndex, address indexed verifiedBy);
    event ArgumentSubmitted(uint256 indexed caseId, uint256 indexed argumentIndex, bytes32 contentHash, address submittedBy);
    event CaseStatusChanged(uint256 indexed caseId, CaseStatus status, address indexed updatedBy);
    event DecisionHashAnchored(uint256 indexed caseId, bytes32 decisionHash, address indexed recordedBy);

    modifier onlyAdministrator() {
        if (msg.sender != administrator) revert Unauthorized();
        _;
    }

    modifier caseExists(uint256 caseId) {
        if (caseId == 0 || caseId > caseCount) revert CaseNotFound();
        _;
    }

    constructor() {
        administrator = msg.sender;
        roles[msg.sender] = Role.Clerk;
        emit RoleUpdated(msg.sender, Role.Clerk);
    }

    function setRole(address account, Role role) external onlyAdministrator {
        if (account == address(0) || role == Role.None) revert InvalidInput();
        roles[account] = role;
        emit RoleUpdated(account, role);
    }

    function revokeRole(address account) external onlyAdministrator {
        if (account == address(0) || account == administrator) revert InvalidInput();
        roles[account] = Role.None;
        emit RoleUpdated(account, Role.None);
    }

    function createCase(bytes32 matterIdHash, bytes32 metadataHash) external returns (uint256 caseId) {
        if (roles[msg.sender] != Role.Clerk) revert Unauthorized();
        if (matterIdHash == bytes32(0)) revert InvalidInput();
        caseId = ++caseCount;
        caseRecords[caseId] = CaseRecord({
            matterIdHash: matterIdHash,
            metadataHash: metadataHash,
            decisionHash: bytes32(0),
            createdAt: uint64(block.timestamp),
            status: CaseStatus.Open,
            createdBy: msg.sender
        });
        emit CaseCreated(caseId, matterIdHash, msg.sender);
    }

    function anchorMetadata(uint256 caseId, bytes32 metadataHash) external caseExists(caseId) {
        if (roles[msg.sender] != Role.Clerk) revert Unauthorized();
        if (metadataHash == bytes32(0)) revert InvalidInput();
        CaseRecord storage record = caseRecords[caseId];
        if (record.status == CaseStatus.Closed) revert InvalidStatus();
        record.metadataHash = metadataHash;
        emit CaseMetadataAnchored(caseId, metadataHash, msg.sender);
    }

    function submitEvidence(uint256 caseId, bytes32 contentHash)
        external
        caseExists(caseId)
        returns (uint256 evidenceIndex)
    {
        if (roles[msg.sender] != Role.Clerk && roles[msg.sender] != Role.Counsel) revert Unauthorized();
        if (contentHash == bytes32(0)) revert InvalidInput();
        if (caseRecords[caseId].status == CaseStatus.Closed) revert InvalidStatus();
        if (evidenceHashExists[caseId][contentHash]) revert DuplicateEvidence();
        evidenceHashExists[caseId][contentHash] = true;
        evidenceIndex = evidenceRecords[caseId].length;
        evidenceRecords[caseId].push(EvidenceRecord({
            contentHash: contentHash,
            submittedBy: msg.sender,
            verifiedBy: address(0),
            submittedAt: uint64(block.timestamp),
            verifiedAt: 0
        }));
        emit EvidenceSubmitted(caseId, evidenceIndex, contentHash, msg.sender);
    }

    function verifyEvidence(uint256 caseId, uint256 evidenceIndex) external caseExists(caseId) {
        if (roles[msg.sender] != Role.Verifier) revert Unauthorized();
        if (evidenceIndex >= evidenceRecords[caseId].length) revert InvalidInput();
        EvidenceRecord storage record = evidenceRecords[caseId][evidenceIndex];
        if (record.verifiedBy != address(0) || record.submittedBy == msg.sender) revert InvalidInput();
        record.verifiedBy = msg.sender;
        record.verifiedAt = uint64(block.timestamp);
        emit EvidenceVerified(caseId, evidenceIndex, msg.sender);
    }

    function submitArgument(uint256 caseId, bytes32 contentHash)
        external
        caseExists(caseId)
        returns (uint256 argumentIndex)
    {
        if (roles[msg.sender] != Role.Counsel) revert Unauthorized();
        if (contentHash == bytes32(0)) revert InvalidInput();
        if (caseRecords[caseId].status == CaseStatus.Closed) revert InvalidStatus();
        argumentIndex = argumentRecords[caseId].length;
        argumentRecords[caseId].push(ArgumentRecord({
            contentHash: contentHash,
            submittedBy: msg.sender,
            submittedAt: uint64(block.timestamp)
        }));
        emit ArgumentSubmitted(caseId, argumentIndex, contentHash, msg.sender);
    }

    function setCaseStatus(uint256 caseId, CaseStatus status) external caseExists(caseId) {
        CaseRecord storage record = caseRecords[caseId];
        if (record.status == CaseStatus.Closed) revert InvalidStatus();
        if (status == CaseStatus.Closed) {
            if (roles[msg.sender] != Role.Judge) revert Unauthorized();
            if (record.decisionHash == bytes32(0)) revert InvalidStatus();
        } else if (roles[msg.sender] != Role.Clerk && roles[msg.sender] != Role.Judge) {
            revert Unauthorized();
        }
        if (status == record.status) revert InvalidStatus();
        record.status = status;
        emit CaseStatusChanged(caseId, status, msg.sender);
    }

    function anchorDecision(uint256 caseId, bytes32 decisionHash) external caseExists(caseId) {
        if (roles[msg.sender] != Role.Judge || decisionHash == bytes32(0)) revert Unauthorized();
        CaseRecord storage record = caseRecords[caseId];
        if (record.status != CaseStatus.Hearing || record.decisionHash != bytes32(0)) revert InvalidStatus();
        record.decisionHash = decisionHash;
        emit DecisionHashAnchored(caseId, decisionHash, msg.sender);
    }

    function getCase(uint256 caseId) external view caseExists(caseId) returns (CaseRecord memory) {
        return caseRecords[caseId];
    }

    function getEvidence(uint256 caseId, uint256 evidenceIndex)
        external
        view
        caseExists(caseId)
        returns (EvidenceRecord memory)
    {
        if (evidenceIndex >= evidenceRecords[caseId].length) revert InvalidInput();
        return evidenceRecords[caseId][evidenceIndex];
    }

    function getEvidenceCount(uint256 caseId) external view caseExists(caseId) returns (uint256) {
        return evidenceRecords[caseId].length;
    }

    function getArgument(uint256 caseId, uint256 argumentIndex)
        external
        view
        caseExists(caseId)
        returns (ArgumentRecord memory)
    {
        if (argumentIndex >= argumentRecords[caseId].length) revert InvalidInput();
        return argumentRecords[caseId][argumentIndex];
    }

    function getArgumentCount(uint256 caseId) external view caseExists(caseId) returns (uint256) {
        return argumentRecords[caseId].length;
    }
}
